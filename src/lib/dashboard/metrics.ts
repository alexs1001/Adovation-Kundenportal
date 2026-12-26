import type { LeadStatus } from "@/lib/database.types";
import type { MetricKind } from "@/lib/metrics";
import { change, hasBookingSteps, sumRows, type Change, type PerfRow } from "@/lib/tracking/performance";
import type { Bucket, DashboardRange, Span } from "./range";

/**
 * Turns plain rows into the figures of the dashboard. Pure, no I/O.
 *
 * Two clocks: requests, contact rate, response time and conversion belong to the day a
 * lead arrived; orders and their value to the day they were won. "Orders this week" is
 * what a craftsman means by it, even if the lead is a month old. The report page counts
 * by arrival throughout, so the tiles say which one they use.
 */

export interface LeadRow {
  createdAt: string;
  status: LeadStatus;
}
export interface OrderRow {
  closedAt: string;
  value: number | null;
}
/** First status change of a lead away from "new". */
export interface ResponseRow {
  createdAt: string;
  respondedAt: string;
}

/** Where the visits were counted. Campaigns and website are never mixed. */
export type VisitArea = "campaigns" | "website";

export interface DashboardRows {
  /** Without test leads, for both periods. */
  leads: LeadRow[];
  orders: OrderRow[];
  responses: ResponseRow[];
  /** Page visits per day; null if nothing is measured for this client. */
  visits: { area: VisitArea; current: PerfRow[]; previous: PerfRow[] } | null;
}

export type MetricKey = "leads" | "contacted" | "response" | "orders" | "value" | "visits" | "conversion";

export interface Metric {
  key: MetricKey;
  kind: MetricKind;
  current: number | null;
  previous: number | null;
  change: Change;
  /** One value per bucket; null where there is nothing to average. Empty if not available per bucket. */
  series: (number | null)[];
  previousSeries: (number | null)[];
  /** One value per trend step of the range. */
  trend: (number | null)[];
}

export interface DashboardMetrics {
  metrics: Partial<Record<MetricKey, Metric>>;
  /** Page visits count booked appointments as conversion instead of sent forms. */
  bookings: boolean;
  /** What visitors and conversion rate are about; null if nothing is measured. */
  area: VisitArea | null;
}

const inSpan = (at: number, s: Pick<Span, "from" | "to">) =>
  at >= Date.parse(s.from) && at < Date.parse(s.to);

/** Values per bucket; the pure function `reduce` decides what a bucket shows. */
function perBucket<T>(
  buckets: Bucket[],
  rows: readonly T[],
  time: (row: T) => number,
  reduce: (rows: T[]) => number | null,
): (number | null)[] {
  const groups = buckets.map((): T[] => []);
  for (const row of rows) {
    const at = time(row);
    const i = buckets.findIndex((b) => at >= b.from && at < b.to);
    if (i >= 0) groups[i]!.push(row);
  }
  return groups.map(reduce);
}

const average = (values: number[]) =>
  values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;
const share = (part: number, total: number) => (total === 0 ? null : part / total);
const isContacted = (l: LeadRow) => l.status !== "new" && l.status !== "invalid";

export function dashboardMetrics(rows: DashboardRows, range: DashboardRange, now: Date): DashboardMetrics {
  const leads = rows.leads.filter((l) => l.status !== "invalid");
  const { previous } = range;

  /** Hours and days that have not started yet are gaps, not zeros. */
  const past = (buckets: Bucket[], series: (number | null)[]) =>
    series.map((v, i) => (buckets[i]!.from > now.getTime() ? null : v));

  function build<T>(
    key: MetricKey,
    kind: MetricKind,
    list: readonly T[],
    time: (row: T) => string,
    reduce: (rows: T[]) => number | null,
  ): Metric {
    const at = (row: T) => Date.parse(time(row));
    const current = reduce(list.filter((r) => inSpan(at(r), range)));
    const before = reduce(list.filter((r) => inSpan(at(r), previous)));
    return {
      key,
      kind,
      current,
      previous: before,
      change: change({ kind: kind === "percent" ? "rate" : "count", current, previous: before }),
      series: past(range.buckets, perBucket(range.buckets, list, at, reduce)),
      previousSeries: perBucket(previous.buckets, list, at, reduce),
      trend: past(range.trendBuckets, perBucket(range.trendBuckets, list, at, reduce)),
    };
  }

  const metrics: DashboardMetrics["metrics"] = {
    leads: build(
      "leads",
      "int",
      leads,
      (l) => l.createdAt,
      (r) => r.length,
    ),
    contacted: build(
      "contacted",
      "percent",
      leads,
      (l) => l.createdAt,
      (r) => share(r.filter(isContacted).length, r.length),
    ),
    response: build(
      "response",
      "duration",
      rows.responses,
      (r) => r.createdAt,
      (list) => average(list.map((r) => (Date.parse(r.respondedAt) - Date.parse(r.createdAt)) / 60_000)),
    ),
    orders: build(
      "orders",
      "int",
      rows.orders,
      (o) => o.closedAt,
      (r) => r.length,
    ),
    value: build(
      "value",
      "currency",
      rows.orders,
      (o) => o.closedAt,
      (list) => list.reduce((sum, o) => sum + (o.value ?? 0), 0),
    ),
  };

  let bookings = false;
  if (rows.visits) {
    const { visits } = rows;
    const total = { current: sumRows(visits.current), previous: sumRows(visits.previous) };
    bookings = hasBookingSteps(total.current, total.previous);
    const goal = (t: ReturnType<typeof sumRows>) => share(bookings ? t.bookings : t.formSubmits, t.visits);
    // Visits come per day, so "heute" has a total but no hours.
    const series = (list: PerfRow[], buckets: Bucket[], reduce: (rows: PerfRow[]) => number | null) =>
      range.unit === "hour" ? [] : perBucket(buckets, list, (r) => noon(r.day), reduce);
    const metric = (
      key: MetricKey,
      kind: MetricKind,
      reduce: (t: ReturnType<typeof sumRows>) => number | null,
    ): Metric => {
      const current = reduce(total.current);
      const before = reduce(total.previous);
      return {
        key,
        kind,
        current,
        previous: before,
        change: change({ kind: kind === "percent" ? "rate" : "count", current, previous: before }),
        series: series(visits.current, range.buckets, (r) => reduce(sumRows(r))),
        previousSeries: series(visits.previous, previous.buckets, (r) => reduce(sumRows(r))),
        trend: series(visits.current, range.trendBuckets, (r) => reduce(sumRows(r))),
      };
    };
    metrics.visits = metric("visits", "int", (t) => t.visits);
    metrics.conversion = metric("conversion", "percent", goal);
  }

  return { metrics, bookings, area: rows.visits?.area ?? null };
}

/** An instant that lies on this calendar day in Berlin, summer and winter. */
const noon = (day: string) => Date.parse(`${day}T11:00:00Z`);

/** Keeps the first status change per lead. */
export function firstResponses(
  rows: readonly { leadId: string; createdAt: string; respondedAt: string }[],
): ResponseRow[] {
  const first = new Map<string, ResponseRow>();
  for (const r of rows) {
    const known = first.get(r.leadId);
    if (!known || Date.parse(r.respondedAt) < Date.parse(known.respondedAt)) {
      first.set(r.leadId, { createdAt: r.createdAt, respondedAt: r.respondedAt });
    }
  }
  return [...first.values()];
}
