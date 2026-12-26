import { describe, expect, it } from "vitest";
import { pageResults, sumSiteLeads } from "./results";

const leads = (n: number, won = 0, wonValue = 0) => ({ leads: n, contacted: 0, won, wonValue });

describe("pageResults", () => {
  it("counts leads as requests in both periods as soon as one of them has any", () => {
    const r = pageResults(
      { visits: 200, formSubmits: 12, leads: leads(10, 2, 9000) },
      { visits: 100, formSubmits: 4, leads: leads(0) },
    );
    expect(r.fromLeads).toBe(true);
    expect(r.current).toEqual({ visits: 200, requests: 10, rate: 0.05, won: 2, wonValue: 9000 });
    expect(r.previous.requests).toBe(0);
  });

  it("falls back to sent forms and has no rate without visitors", () => {
    const r = pageResults(
      { visits: 50, formSubmits: 5, leads: leads(0) },
      { visits: 0, formSubmits: 0, leads: leads(0) },
    );
    expect(r.fromLeads).toBe(false);
    expect(r.current.rate).toBeCloseTo(0.1);
    expect(r.previous.rate).toBeNull();
  });

  it("adds up only the given sites", () => {
    const map = new Map([
      ["a", leads(3, 1, 100)],
      ["b", leads(2, 1, 50)],
      ["c", leads(9)],
    ]);
    expect(sumSiteLeads(map, ["a", "b", "unknown"])).toMatchObject({ leads: 5, won: 2, wonValue: 150 });
  });
});
