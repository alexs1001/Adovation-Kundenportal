import { describe, expect, it } from "vitest";
import { parseReportPeriod, reportRange } from "./range";

describe("reportRange", () => {
  const winter = new Date("2026-12-15T23:30:00Z"); // 16 Dec, 00:30 in Berlin

  it("starts the month at midnight Berlin time", () => {
    expect(reportRange("month", winter)).toEqual({ from: "2026-11-30T23:00:00.000Z", to: null });
  });

  it("uses the Berlin date at the turn of the month", () => {
    const newMonth = new Date("2026-11-30T23:30:00Z"); // already 1 Dec in Berlin
    expect(reportRange("month", newMonth).from).toBe("2026-11-30T23:00:00.000Z");
  });

  it("covers the whole previous month, across a DST change", () => {
    expect(reportRange("last_month", new Date("2026-11-10T12:00:00Z"))).toEqual({
      from: "2026-09-30T22:00:00.000Z",
      to: "2026-10-31T23:00:00.000Z",
    });
  });

  it("wraps into the previous year in January", () => {
    expect(reportRange("last_month", new Date("2027-01-05T12:00:00Z"))).toEqual({
      from: "2026-11-30T23:00:00.000Z",
      to: "2026-12-31T23:00:00.000Z",
    });
  });

  it("counts rolling windows from now", () => {
    expect(reportRange("30", winter).from).toBe("2026-11-15T23:30:00.000Z");
  });

  it("starts the year on 1 January Berlin time", () => {
    expect(reportRange("year", winter).from).toBe("2025-12-31T23:00:00.000Z");
  });

  it("has no bounds for all", () => {
    expect(reportRange("all", winter)).toEqual({ from: null, to: null });
  });
});

describe("parseReportPeriod", () => {
  it("falls back to the current month", () => {
    expect(parseReportPeriod(undefined)).toBe("month");
    expect(parseReportPeriod("bogus")).toBe("month");
    expect(parseReportPeriod("90")).toBe("90");
  });
});
