import { describe, expect, it } from "vitest";
import {
  breakdown,
  change,
  daily,
  funnel,
  hasBookingSteps,
  hasVariants,
  kpis,
  sumRows,
  type PerfRow,
} from "./performance";

const row = (p: Partial<PerfRow>): PerfRow => ({
  day: "2026-12-01",
  source: "google",
  device: "mobile",
  variant: null,
  visits: 0,
  formViews: 0,
  formSubmits: 0,
  bookingViews: 0,
  bookings: 0,
  ...p,
});

const rows: PerfRow[] = [
  row({ visits: 100, formViews: 40, formSubmits: 20, bookingViews: 15, bookings: 10, variant: "a" }),
  row({
    device: "desktop",
    visits: 50,
    formViews: 10,
    formSubmits: 5,
    bookingViews: 5,
    bookings: 2,
    variant: "b",
  }),
  row({ day: "2026-12-03", source: null, visits: 50, formViews: 10, formSubmits: 5 }),
];

describe("page performance aggregation", () => {
  it("sums rows and computes the KPIs", () => {
    const t = sumRows(rows);
    expect(t).toEqual({ visits: 200, formViews: 60, formSubmits: 30, bookingViews: 20, bookings: 12 });
    const k = Object.fromEntries(
      kpis(t, { visits: 100, formViews: 30, formSubmits: 10, bookingViews: 5, bookings: 0 }).map((x) => [
        x.key,
        x,
      ]),
    );
    expect(k.visits!.current).toBe(200);
    expect(k.ctaRate!.current).toBeCloseTo(0.3);
    expect(k.formRate!.current).toBeCloseTo(0.5);
    expect(k.bookings!.current).toBe(12);
    expect(k.conversion!.current).toBeCloseTo(0.06);
    expect(change(k.visits!)).toEqual({ kind: "percent", value: 100 });
    expect(change(k.ctaRate!)).toEqual({ kind: "points", value: 0 });
    expect(change(k.formRate!).kind).toBe("points");
    expect((change(k.formRate!) as { value: number }).value).toBeCloseTo(50 - 33.333, 2);
    expect(change(k.bookings!)).toEqual({ kind: "new" });
  });

  it("has no comparison without data", () => {
    const empty = sumRows([]);
    const k = kpis(empty, empty);
    expect(k.find((x) => x.key === "ctaRate")!.current).toBeNull();
    expect(k.map(change).every((c) => c.kind === "none")).toBe(true);
  });

  it("builds the funnel with drop-off between stages", () => {
    const stages = funnel(sumRows(rows), true);
    expect(stages.map((s) => s.count)).toEqual([200, 60, 30, 20, 12]);
    expect(stages[0]!.dropOff).toBeNull();
    expect(stages[1]!.dropOff).toBeCloseTo(0.7);
    expect(stages[4]!.ofFirst).toBeCloseTo(0.06);
    expect(funnel(sumRows(rows), false)).toHaveLength(3);
    expect(funnel(sumRows([]), true).every((s) => s.ofFirst === 0)).toBe(true);
  });

  it("shows booking stages only if the site reports them", () => {
    expect(hasBookingSteps(sumRows(rows))).toBe(true);
    expect(hasBookingSteps(sumRows([rows[2]!]), sumRows([]))).toBe(false);
  });

  it("fills every day of the range", () => {
    const points = daily(rows, ["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(points).toEqual([
      { day: "2026-12-01", visits: 150, formSubmits: 25, bookings: 12 },
      { day: "2026-12-02", visits: 0, formSubmits: 0, bookings: 0 },
      { day: "2026-12-03", visits: 50, formSubmits: 5, bookings: 0 },
    ]);
  });

  it("breaks down by source, device and variant", () => {
    expect(breakdown(rows, "source").map((r) => [r.label, r.visits])).toEqual([
      ["google", 150],
      ["Direkt / unbekannt", 50],
    ]);
    expect(breakdown(rows, "device").map((r) => [r.label, r.visits, r.bookings])).toEqual([
      ["Handy", 150, 10],
      ["Computer", 50, 2],
    ]);
    expect(breakdown(rows, "variant").map((r) => r.label)).toEqual(["a", "b", "Ohne Variante"]);
    expect(hasVariants(rows)).toBe(true);
    expect(hasVariants([rows[2]!])).toBe(false);
  });

  it("folds the long tail into Sonstige", () => {
    const many = Array.from({ length: 12 }, (_, i) => row({ source: `s${i}`, visits: 100 - i }));
    const b = breakdown(many, "source", 5);
    expect(b).toHaveLength(5);
    expect(b[4]).toMatchObject({ label: "Sonstige", visits: 96 + 95 + 94 + 93 + 92 + 91 + 90 + 89 });
  });
});
