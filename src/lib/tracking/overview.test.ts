import { describe, expect, it } from "vitest";
import { healthLabel, siteConversion, siteHealth } from "./overview";

const now = new Date("2026-12-19T12:00:00Z");
const zero = { visits: 0, formSubmits: 0, bookingViews: 0, bookings: 0 };

describe("site overview", () => {
  it("flags sites without domain, without data and those that went quiet", () => {
    expect(siteHealth({ domains: [] }, "2026-12-19T11:00:00Z", now)).toEqual({ kind: "no_domain" });
    expect(siteHealth({ domains: ["a.de"] }, null, now)).toEqual({ kind: "never" });
    expect(siteHealth({ domains: ["a.de"] }, "2026-12-17T12:00:00Z", now)).toEqual({ kind: "ok" });
    const stale = siteHealth({ domains: ["a.de"] }, "2026-12-15T11:00:00Z", now);
    expect(stale).toEqual({ kind: "stale", days: 4 });
    expect(healthLabel(stale)).toBe("Seit 4 Tagen keine Besuche");
  });

  it("measures bookings if the site has booking steps, else forms", () => {
    expect(siteConversion({ ...zero, visits: 100, formSubmits: 10, bookings: 4 }, zero)).toEqual({
      goal: "bookings",
      current: 0.04,
      previous: null,
    });
    expect(
      siteConversion({ ...zero, visits: 50, formSubmits: 5 }, { ...zero, visits: 40, formSubmits: 2 }),
    ).toEqual({
      goal: "forms",
      current: 0.1,
      previous: 0.05,
    });
  });
});
