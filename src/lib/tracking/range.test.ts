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
      cutoff: null,
    });
  });

  it("shows today so far and compares with yesterday up to the same time", () => {
    // 14:36 in Berlin on 21 Dec.
    const r = parsePerfRange({ period: "heute" }, new Date("2026-12-21T13:36:00Z"));
    expect(r.period).toBe("heute");
    expect([r.firstDay, r.lastDay]).toEqual(["2026-12-21", "2026-12-21"]);
    expect(r.days).toEqual(["2026-12-21"]);
    expect(r.from).toBe("2026-12-20T23:00:00.000Z");
    expect(r.to).toBe("2026-12-21T23:00:00.000Z");
    expect(r.previous).toEqual({
      firstDay: "2026-12-20",
      lastDay: "2026-12-20",
      from: "2026-12-19T23:00:00.000Z",
      to: "2026-12-20T13:36:00.000Z",
      cutoff: "2026-12-20T13:36:00.000Z",
    });
  });

  it("keeps the cutoff for today inside yesterday across a DST change", () => {
    // 29 Mar 2026 has only 23 hours; 23:30 on 30 Mar is 23.5 h after midnight.
    const r = parsePerfRange({ period: "heute" }, new Date("2026-03-30T21:30:00Z"));
    expect(r.previous.from).toBe("2026-03-28T23:00:00.000Z");
    expect(r.previous.to).toBe("2026-03-29T22:00:00.000Z");
  });

  it("shows yesterday and compares with the day before", () => {
    const r = parsePerfRange({ period: "gestern" }, now);
    expect(r.period).toBe("gestern");
    expect(r.days).toEqual(["2026-12-18"]);
    expect(r.from).toBe("2026-12-17T23:00:00.000Z");
    expect(r.to).toBe("2026-12-18T23:00:00.000Z");
    expect(r.previous).toEqual({
      firstDay: "2026-12-17",
      lastDay: "2026-12-17",
      from: "2026-12-16T23:00:00.000Z",
      to: "2026-12-17T23:00:00.000Z",
      cutoff: null,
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
