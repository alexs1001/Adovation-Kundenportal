import { formatMetric } from "@/lib/metrics";
import { AREA_HINTS, CONVERSION_BOOKING_HINT, LOWER_IS_BETTER, METRIC_HINTS, METRIC_LABELS } from "./labels";
import type { DashboardMetrics, Metric, MetricKey } from "./metrics";
import type { DashboardRange } from "./range";

const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
const point = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });

export interface DeltaView {
  text: string;
  direction: "up" | "down" | "flat";
  good?: boolean;
}

/** "+24 %", "−1,2 Pkt." or null when there is nothing to compare with. */
export function deltaView(metric: Metric): DeltaView | null {
  const { change, key } = metric;
  if (change.kind === "none") return null;
  if (change.kind === "new") return { text: "neu", direction: "up" };
  const digits = change.kind === "percent" ? number : point;
  const text = digits.format(Math.abs(change.value));
  if (text === "0") return { text: "unverändert", direction: "flat" };
  const up = change.value > 0;
  return {
    text: `${up ? "+" : "−"}${text} ${change.kind === "percent" ? "%" : "Pkt."}`,
    direction: up ? "up" : "down",
    good: LOWER_IS_BETTER.has(key) ? !up : up,
  };
}

/** Up to five tiles: with measured pages the conversion rate, otherwise how many were contacted. */
export function tileMetrics({ metrics }: DashboardMetrics): Metric[] {
  const keys: MetricKey[] = [
    "leads",
    metrics.conversion && metrics.conversion.current !== null ? "conversion" : "contacted",
    "response",
    "orders",
    "value",
  ];
  return keys.flatMap((k) => metrics[k] ?? []);
}

export function metricHint(key: MetricKey, { bookings, area }: Pick<DashboardMetrics, "bookings" | "area">) {
  const hint = key === "conversion" && bookings ? CONVERSION_BOOKING_HINT : METRIC_HINTS[key];
  return area && (key === "conversion" || key === "visits") ? `${hint} ${AREA_HINTS[area]}` : hint;
}

export interface ChartMetric {
  key: MetricKey;
  label: string;
  kind: Metric["kind"];
  total: number | null;
  delta: DeltaView | null;
  series: (number | null)[];
  previousSeries: (number | null)[];
}

/** Counts and sums only: an average has gaps on days without data, a line would hide them. */
export function chartMetrics({ metrics }: DashboardMetrics): ChartMetric[] {
  return (["leads", "orders", "value", "visits"] as const).flatMap((key) => {
    const m = metrics[key];
    if (!m || m.series.length === 0) return [];
    return {
      key,
      label: METRIC_LABELS[key],
      kind: m.kind,
      total: m.current,
      delta: deltaView(m),
      series: m.series,
      previousSeries: m.previousSeries,
    };
  });
}

/** Exact previous value for the tooltip-like line below a figure. */
export const previousText = (m: Metric) =>
  m.previous === null ? "kein Vergleich möglich" : `davor ${formatMetric(m.previous, m.kind)}`;

/** Lead list for the period of the dashboard, as close as its filters get. */
export function leadsHref(range: DashboardRange, clientId: string | null, status = "all") {
  const p = new URLSearchParams({ status });
  if (range.period === "7" || range.period === "30" || range.period === "month")
    p.set("period", range.period);
  if (clientId) p.set("client", clientId);
  return `/leads?${p}`;
}
