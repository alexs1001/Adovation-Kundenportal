import { describe, expect, it } from "vitest";
import { navGroups } from "@/lib/nav";
import { planHop } from "./hop";
import { EXAMPLE_LEAD_PATH, tourSteps } from "./steps";

const items = (admin: boolean) =>
  navGroups({ admin, reports: true, campaigns: true, website: true }).flatMap((g) => g.items);
const nav = items(false);

describe("planHop", () => {
  it("points at the menu entry when the section changes", () => {
    const hop = planHop({ from: "/dashboard", to: "/leads", nav, tabBar: false })!;
    expect(hop.title).toBe("Weiter zu „Leads“");
    expect(hop.target).toContain('a[href="/leads"]');
    expect([hop.from?.label, hop.to.label]).toEqual(["Dashboard", "Leads"]);
  });

  it("leads back the same way", () => {
    const hop = planHop({ from: "/heute", to: "/dashboard", nav, tabBar: true, back: true })!;
    expect(hop.title).toBe("Zurück zu „Dashboard“");
  });

  it("goes through „Mehr“ on phones for entries without a tab", () => {
    const hop = planHop({ from: "/dashboard", to: "/heute", nav, tabBar: true })!;
    expect(hop.target).toContain("account");
    expect(hop.from?.label).toBe("Mehr");
    expect(hop.text).toContain("„Mehr“");
    expect(hop.inSheet).toContain('a[href="/heute"]');
    expect(planHop({ from: "/dashboard", to: "/heute", nav, tabBar: false })!.target).toContain("/heute");
  });

  it("shows the tap inside the sheet for every entry without a tab", () => {
    for (const menu of [items(true), items(false)]) {
      for (const item of menu) {
        const hop = planHop({ from: "/konto", to: item.href, nav: menu, tabBar: true })!;
        expect(Boolean(hop.inSheet), item.label).toBe(Boolean(item.secondary));
      }
    }
  });

  it("opens the example from the list, and stays quiet inside a section", () => {
    expect(planHop({ from: "/leads", to: EXAMPLE_LEAD_PATH, nav, tabBar: true })!.target).toContain(
      "lead-list",
    );
    expect(planHop({ from: EXAMPLE_LEAD_PATH, to: "/leads", nav, tabBar: true })).toBeNull();
    expect(planHop({ from: "/leads", to: "/unbekannt", nav, tabBar: true })).toBeNull();
  });

  it("explains every change of page in the whole tour", () => {
    for (const admin of [true, false]) {
      const menu = items(admin);
      let at = admin ? "/admin" : "/dashboard";
      for (const step of tourSteps({ admin, nav: menu.map((i) => i.href) })) {
        if (!step.path || step.path === at) continue;
        for (const tabBar of [true, false]) {
          expect(planHop({ from: at, to: step.path, nav: menu, tabBar }), step.id).not.toBeNull();
        }
        at = step.path;
      }
    }
  });
});
