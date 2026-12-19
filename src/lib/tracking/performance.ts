/**
 * Turns the rows of page_performance() into what the tab shows. Pure, no I/O.
 * One row = visits of one day with one source/device/variant combination;
 * rows are additive.
 */

export interface PerfRow {
  day: string;
  source: string | null;
  device: string;
  variant: string | null;
  visits: number;
  formViews: number;
  formSubmits: number;
  bookingViews: number;
  bookings: number;
}

export interface PerfTotals {
  visits: number;
  formViews: number;
  formSubmits: number;
  bookingViews: number;
  bookings: number;
}

export const EMPTY_TOTALS: PerfTotals = {
  visits: 0,
  formViews: 0,
  formSubmits: 0,
  bookingViews: 0,
  bookings: 0,
};

export function sumRows(rows: readonly PerfRow[]): PerfTotals {
  return rows.reduce<PerfTotals>(
    (acc, r) => ({
      visits: acc.visits + r.visits,
      formViews: acc.formViews + r.formViews,
      formSubmits: acc.formSubmits + r.formSubmits,
      bookingViews: acc.bookingViews + r.bookingViews,
      bookings: acc.bookings + r.bookings,
    }),
    EMPTY_TOTALS,
  );
}

/** part / total, or null if there is nothing to divide by. */
export const rate = (part: number, total: number): number | null => (total > 0 ? part / total : null);

export interface Kpi {
  key: "visits" | "ctaRate" | "formRate" | "bookings" | "conversion";
  label: string;
  hint: string;
  kind: "count" | "rate";
  current: number | null;
  previous: number | null;
}

export function kpis(cur: PerfTotals, prev: PerfTotals): Kpi[] {
  return [
    {
      key: "visits",
      label: "Besucher",
      hint: "eindeutige Besucher pro Tag",
      kind: "count",
      current: cur.visits,
      previous: prev.visits,
    },
    {
      key: "ctaRate",
      label: "CTA-Klickrate",
      hint: "Landingpage → Formularseite",
      kind: "rate",
      current: rate(cur.formViews, cur.visits),
      previous: rate(prev.formViews, prev.visits),
    },
    {
      key: "formRate",
      label: "Formular-Abschlussrate",
      hint: "Formularseite → abgeschickt",
      kind: "rate",
      current: rate(cur.formSubmits, cur.formViews),
      previous: rate(prev.formSubmits, prev.formViews),
    },
    {
      key: "bookings",
      label: "Buchungen",
      hint: "gebuchte Termine",
      kind: "count",
      current: cur.bookings,
      previous: prev.bookings,
    },
    {
      key: "conversion",
      label: "Gesamt-Conversion",
      hint: "Besucher → Buchung",
      kind: "rate",
      current: rate(cur.bookings, cur.visits),
      previous: rate(prev.bookings, prev.visits),
    },
  ];
}

export type Change =
  { kind: "none" } | { kind: "new" } | { kind: "percent"; value: number } | { kind: "points"; value: number };

/**
 * Change against the previous period: relative for counts, percentage points
 * for rates ("none" if there is nothing to compare).
 */
export function change(kpi: Pick<Kpi, "kind" | "current" | "previous">): Change {
  const { current, previous } = kpi;
  if (current === null || previous === null) return { kind: "none" };
  if (kpi.kind === "rate") return { kind: "points", value: (current - previous) * 100 };
  if (previous === 0) return current === 0 ? { kind: "none" } : { kind: "new" };
  return { kind: "percent", value: ((current - previous) / previous) * 100 };
}

export interface FunnelStage {
  label: string;
  count: number;
  /** Share of the first stage, 0..1. */
  ofFirst: number;
  /** Share lost since the previous stage, 0..1; null for the first stage. */
  dropOff: number | null;
}

/** Booking stages are left out when the site never reported any booking step. */
export function funnel(t: PerfTotals, withBooking: boolean): FunnelStage[] {
  const stages: [string, number][] = [
    ["Landingpage besucht", t.visits],
    ["Formularseite geöffnet", t.formViews],
    ["Formular abgeschickt", t.formSubmits],
    ...(withBooking
      ? ([
          ["Terminseite geöffnet", t.bookingViews],
          ["Termin gebucht", t.bookings],
        ] as [string, number][])
      : []),
  ];
  return stages.map(([label, count], i) => {
    const before = i > 0 ? stages[i - 1]![1] : null;
    return {
      label,
      count,
      ofFirst: t.visits > 0 ? count / t.visits : 0,
      dropOff: before === null ? null : before > 0 ? Math.max(0, (before - count) / before) : null,
    };
  });
}

export const hasBookingSteps = (...totals: PerfTotals[]) =>
  totals.some((t) => t.bookingViews > 0 || t.bookings > 0);

export interface DayPoint {
  day: string;
  visits: number;
  formSubmits: number;
  bookings: number;
}

/** One point per day of the range, days without visits included. */
export function daily(rows: readonly PerfRow[], days: readonly string[]): DayPoint[] {
  const byDay = new Map<string, DayPoint>(
    days.map((d) => [d, { day: d, visits: 0, formSubmits: 0, bookings: 0 }]),
  );
  for (const r of rows) {
    const p = byDay.get(r.day);
    if (!p) continue;
    p.visits += r.visits;
    p.formSubmits += r.formSubmits;
    p.bookings += r.bookings;
  }
  return [...byDay.values()];
}

export type Dimension = "source" | "device" | "variant";

export interface BreakdownRow {
  key: string;
  label: string;
  visits: number;
  formSubmits: number;
  bookings: number;
}

export const OTHER_KEY = "__other__";

const DEVICE_LABELS: Record<string, string> = { mobile: "Handy", desktop: "Computer" };

export function dimensionLabel(dimension: Dimension, value: string | null): string {
  if (dimension === "device") return DEVICE_LABELS[value ?? ""] ?? "Unbekannt";
  if (dimension === "variant") return value ?? "Ohne Variante";
  return value ?? "Direkt / unbekannt";
}

/**
 * Visits per value of one dimension, most visits first. Beyond `limit` values
 * the rest is folded into "Sonstige".
 */
export function breakdown(rows: readonly PerfRow[], dimension: Dimension, limit = 8): BreakdownRow[] {
  const groups = new Map<string, BreakdownRow>();
  for (const r of rows) {
    const value = r[dimension];
    const key = value ?? "";
    const g = groups.get(key) ?? {
      key,
      label: dimensionLabel(dimension, value),
      visits: 0,
      formSubmits: 0,
      bookings: 0,
    };
    g.visits += r.visits;
    g.formSubmits += r.formSubmits;
    g.bookings += r.bookings;
    groups.set(key, g);
  }
  const sorted = [...groups.values()].sort((a, b) => b.visits - a.visits || a.label.localeCompare(b.label));
  if (sorted.length <= limit) return sorted;
  const rest = sorted.slice(limit - 1).reduce<BreakdownRow>(
    (acc, g) => ({
      ...acc,
      visits: acc.visits + g.visits,
      formSubmits: acc.formSubmits + g.formSubmits,
      bookings: acc.bookings + g.bookings,
    }),
    { key: OTHER_KEY, label: "Sonstige", visits: 0, formSubmits: 0, bookings: 0 },
  );
  return [...sorted.slice(0, limit - 1), rest];
}

/** Whether any visit carried an A/B variant (utm_content). */
export const hasVariants = (rows: readonly PerfRow[]) => rows.some((r) => r.variant !== null);
