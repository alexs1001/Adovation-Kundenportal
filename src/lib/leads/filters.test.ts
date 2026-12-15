import { describe, expect, it } from "vitest";
import { berlinMonthStart, periodStart, searchFilter } from "./filters";

describe("berlinMonthStart", () => {
  it("returns midnight Berlin time on the 1st in winter", () => {
    expect(berlinMonthStart(new Date("2026-12-15T12:00:00Z")).toISOString()).toBe("2026-11-30T23:00:00.000Z");
  });

  it("returns midnight Berlin time on the 1st in summer", () => {
    expect(berlinMonthStart(new Date("2027-07-10T12:00:00Z")).toISOString()).toBe("2027-06-30T22:00:00.000Z");
  });

  it("uses the offset of the 1st when the clocks changed during the month", () => {
    // 30 March 2027 is summer time, 1 March was still winter time.
    // The old calculation used today's offset and started an hour too early.
    expect(berlinMonthStart(new Date("2027-03-30T12:00:00Z")).toISOString()).toBe("2027-02-28T23:00:00.000Z");
    expect(berlinMonthStart(new Date("2027-11-02T12:00:00Z")).toISOString()).toBe("2027-10-31T23:00:00.000Z");
  });

  it("switches month at Berlin midnight, not UTC midnight", () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Berlin.
    expect(berlinMonthStart(new Date("2026-12-31T23:30:00Z")).toISOString()).toBe("2026-12-31T23:00:00.000Z");
  });
});

describe("periodStart", () => {
  it("handles all periods", () => {
    const now = new Date("2026-12-15T12:00:00Z");
    expect(periodStart("all", now)).toBeNull();
    expect(periodStart("7", now)).toBe("2026-12-08T12:00:00.000Z");
    expect(periodStart("month", now)).toBe("2026-11-30T23:00:00.000Z");
  });
});

describe("searchFilter", () => {
  it("matches phone numbers regardless of spaces and dashes", () => {
    const filter = searchFilter("0170 123");
    expect(filter).toContain("phone.match.0[^0-9]*1[^0-9]*7[^0-9]*0[^0-9]*1[^0-9]*2[^0-9]*3");
    const regex = new RegExp(filter.match(/phone\.match\.([^,]+)/)![1]!);
    expect(regex.test("0170 1234567")).toBe(true);
    expect(regex.test("0170-123 45 67")).toBe(true);
    expect(regex.test("0171 1234567")).toBe(false);
  });

  it("searches text fields with ilike", () => {
    expect(searchFilter("Muster")).toBe(
      "name.ilike.%Muster%,phone.ilike.%Muster%,postal_code.ilike.%Muster%,email.ilike.%Muster%",
    );
  });
});
