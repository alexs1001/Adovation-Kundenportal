import { describe, expect, it } from "vitest";
import { addDays, berlinToday, daysBetween, MAX_CUSTOM_DAYS, parsePerfRange } from "./range";

// 19 Dec 2026, 00:30 in Berlin (23:30 UTC on the 18th).
const now = new Date("2026-12-18T23:30:00Z");

describe("page performance ranges", () => {
  it("uses Berlin days", () => {
    expect(berlinToday(now)).toBe("2026-12-19");
  });

  it("ends the fixed periods today and compares with the period before", () => {
    const r = parsePerfRange({ period: "7" }, now);
    expect(r.firstDay).toBe("2026-12-13");
    expect(r.lastDay).toBe("2026-12-19");
    expect(r.days).toHaveLength(7);
    expect(r.from).toBe("2026-12-12T23:00:00.000Z");
    expect(r.to).toBe("2026-12-19T23:00:00.000Z");
    expect(r.previous).toEqual({
      firstDay: "2026-12-06",
      lastDay: "2026-12-12",
      from: "2026-12-05T23:00:00.000Z",
      to: "2026-12-12T23:00:00.000Z",
    });
  });

  it("falls back to 30 days", () => {
    expect(parsePerfRange({}, now).days).toHaveLength(30);
    expect(parsePerfRange({ period: "nonsense" }, now).period).toBe("30");
    expect(parsePerfRange({ period: "custom", from: "2026-02-30", to: "2026-03-01" }, now).period).toBe("30");
  });

  it("handles custom ranges: swapped, in the future, too long, across DST", () => {
    const swapped = parsePerfRange({ period: "custom", from: "2026-12-10", to: "2026-12-01" }, now);
    expect([swapped.firstDay, swapped.lastDay]).toEqual(["2026-12-01", "2026-12-10"]);
    const future = parsePerfRange({ period: "custom", from: "2026-12-15", to: "2027-01-31" }, now);
    expect([future.firstDay, future.lastDay]).toEqual(["2026-12-15", "2026-12-19"]);
    const long = parsePerfRange({ period: "custom", from: "2020-01-01", to: "2026-12-19" }, now);
    expect(long.days).toHaveLength(MAX_CUSTOM_DAYS);
    const dst = parsePerfRange({ period: "custom", from: "2026-03-29", to: "2026-03-29" }, now);
    expect(dst.from).toBe("2026-03-28T23:00:00.000Z");
    expect(dst.to).toBe("2026-03-29T22:00:00.000Z");
    expect(dst.previous.lastDay).toBe("2026-03-28");
  });

  it("does day arithmetic", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2026-12-01", "2026-12-31")).toBe(31);
  });
});
