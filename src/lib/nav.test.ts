import { describe, expect, it } from "vitest";
import { activeHref, navGroups } from "./nav";

const hrefs = (access: Parameters<typeof navGroups>[0]) =>
  navGroups(access).flatMap((g) => g.items.map((i) => i.href));

describe("navGroups", () => {
  it("starts with the dashboard and leaves out sections that are switched off", () => {
    expect(hrefs({ admin: false, reports: false, campaigns: false, website: false })).toEqual([
      "/dashboard",
      "/heute",
      "/leads",
      "/leads/board",
      "/chat",
      "/messages",
    ]);
    expect(hrefs({ admin: false, reports: true, campaigns: true, website: true })).toEqual([
      "/dashboard",
      "/heute",
      "/leads",
      "/leads/board",
      "/campaigns",
      "/website",
      "/reports",
      "/chat",
      "/messages",
    ]);
  });

  it("shows campaigns and website only if booked", () => {
    const only = hrefs({ admin: false, reports: true, campaigns: false, website: true });
    expect(only).toContain("/website");
    expect(only).not.toContain("/campaigns");
  });

  it("never has more than four entries in the tab bar", () => {
    for (const admin of [true, false]) {
      const items = navGroups({ admin, reports: true, campaigns: true, website: true }).flatMap(
        (g) => g.items,
      );
      expect(items.filter((i) => !i.secondary)).toHaveLength(4);
    }
  });

  it("gives only admins the client management", () => {
    expect(hrefs({ admin: true, reports: true, campaigns: true, website: true })).toContain("/admin");
    expect(hrefs({ admin: true, reports: true, campaigns: true, website: true })).not.toContain("/campaigns");
    expect(hrefs({ admin: false, reports: true, campaigns: true, website: true })).not.toContain("/admin");
  });
});

describe("activeHref", () => {
  const items = navGroups({ admin: true, reports: true, campaigns: true, website: true }).flatMap(
    (g) => g.items,
  );
  it("picks the most specific entry", () => {
    expect(activeHref("/leads", items)).toBe("/leads");
    expect(activeHref("/leads/123", items)).toBe("/leads");
    expect(activeHref("/leads/board", items)).toBe("/leads/board");
    expect(activeHref("/admin/clients/1", items)).toBe("/admin");
    expect(activeHref("/konto", items)).toBeNull();
    expect(activeHref("/leadsx", items)).toBeNull();
  });
});
