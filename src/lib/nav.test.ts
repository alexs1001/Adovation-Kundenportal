import { describe, expect, it } from "vitest";
import { activeHref, navGroups } from "./nav";

const hrefs = (access: Parameters<typeof navGroups>[0]) =>
  navGroups(access).flatMap((g) => g.items.map((i) => i.href));

describe("navGroups", () => {
  it("starts with the dashboard and leaves out sections that are switched off", () => {
    expect(hrefs({ admin: false, reports: false, performance: false })).toEqual([
      "/dashboard",
      "/leads",
      "/leads/board",
    ]);
    expect(hrefs({ admin: false, reports: true, performance: true })).toEqual([
      "/dashboard",
      "/leads",
      "/leads/board",
      "/reports",
      "/performance",
    ]);
  });

  it("gives only admins the client management", () => {
    expect(hrefs({ admin: true, reports: true, performance: true })).toContain("/admin");
    expect(hrefs({ admin: true, reports: true, performance: true })).not.toContain("/performance");
    expect(hrefs({ admin: false, reports: true, performance: true })).not.toContain("/admin");
  });
});

describe("activeHref", () => {
  const items = navGroups({ admin: true, reports: true, performance: true }).flatMap((g) => g.items);
  it("picks the most specific entry", () => {
    expect(activeHref("/leads", items)).toBe("/leads");
    expect(activeHref("/leads/123", items)).toBe("/leads");
    expect(activeHref("/leads/board", items)).toBe("/leads/board");
    expect(activeHref("/admin/clients/1", items)).toBe("/admin");
    expect(activeHref("/konto", items)).toBeNull();
    expect(activeHref("/leadsx", items)).toBeNull();
  });
});
