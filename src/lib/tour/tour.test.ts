import { describe, expect, it } from "vitest";
import { placeBubble, scrollNeeded } from "./position";
import { tourSteps } from "./steps";

const ids = (admin: boolean, nav: string[]) => tourSteps({ admin, nav }).map((s) => s.id);

describe("tourSteps", () => {
  it("leads clients only through sections they have", () => {
    const steps = ids(false, ["/leads"]);
    expect(steps[0]).toBe("welcome");
    expect(steps.at(-1)).toBe("account");
    for (const id of ["clients", "new-client", "today", "reports", "campaigns", "website"]) {
      expect(steps).not.toContain(id);
    }
  });

  it("tells visitors of the demo that nothing is saved", () => {
    const steps = tourSteps({ admin: false, demo: true, nav: ["/leads"] });
    expect(steps[0]!.text).toContain("gespeichert wird nichts");
  });

  it("explains the dashboard and the search to everyone", () => {
    for (const admin of [true, false]) {
      expect(ids(admin, ["/dashboard", "/leads"])).toEqual(
        expect.arrayContaining(["attention", "numbers", "search"]),
      );
    }
  });

  it("adds the sections that are switched on", () => {
    const steps = ids(false, ["/heute", "/leads", "/reports", "/campaigns", "/website"]);
    expect(steps).toEqual(expect.arrayContaining(["today", "reports", "campaigns", "website"]));
  });

  it("shows everyone the chat and the announcements", () => {
    for (const admin of [true, false]) {
      const steps = tourSteps({ admin, nav: ["/leads", "/chat"] });
      expect(steps.map((s) => s.id)).toEqual(expect.arrayContaining(["chat", "messages"]));
      expect(steps.find((s) => s.id === "messages")!.path).toBe(admin ? "/admin/messages" : "/messages");
    }
  });

  it("shows admins how to manage clients", () => {
    expect(ids(true, ["/admin", "/leads", "/reports"])).toEqual(
      expect.arrayContaining(["clients", "new-client", "reports"]),
    );
  });
});

describe("placeBubble", () => {
  const phone = { width: 390, height: 664 };
  const desktop = { width: 1440, height: 900 };
  const bubble = { width: 366, height: 230 };

  it("sits beside the sidebar and points left", () => {
    const p = placeBubble({ top: 100, left: 12, width: 230, height: 120 }, bubble, desktop);
    expect(p.arrow.side).toBe("left");
    expect(p.bubble.left).toBeGreaterThan(242);
  });

  it("goes above the tab bar at the bottom of a phone", () => {
    const p = placeBubble({ top: 604, left: 0, width: 390, height: 60 }, bubble, phone);
    expect(p.arrow.side).toBe("bottom");
    expect(p.bubble.top + bubble.height).toBeLessThan(p.hole.top);
  });

  it("cuts tall targets so the bubble stays on screen", () => {
    const p = placeBubble({ top: 90, left: 16, width: 358, height: 2000 }, bubble, phone);
    expect(p.arrow.side).toBe("top");
    expect(p.bubble.top + bubble.height).toBeLessThanOrEqual(phone.height);
    expect(p.hole.top + p.hole.height).toBeLessThan(p.bubble.top);
  });

  it("leaves something to see on a low screen that cannot scroll", () => {
    const low = { width: 320, height: 568 };
    const p = placeBubble({ top: 275, left: 16, width: 288, height: 200 }, { width: 296, height: 271 }, low);
    expect(p.hole.height).toBeGreaterThan(100);
    expect(p.bubble.top + 271).toBeLessThan(p.hole.top);
  });

  it("keeps bubble and arrow on screen for a target in the corner", () => {
    const p = placeBubble({ top: 12, left: 290, width: 40, height: 40 }, bubble, phone);
    expect(p.bubble.left + bubble.width).toBeLessThanOrEqual(phone.width);
    expect(p.bubble.left + p.arrow.offset).toBeCloseTo(310, 0);
  });
});

describe("scrollNeeded", () => {
  it("leaves the page alone when target and bubble fit", () => {
    expect(scrollNeeded({ top: 200, left: 0, width: 300, height: 80 }, 230, 900, 80)).toBe(0);
  });

  it("brings targets below or above the screen to the top", () => {
    expect(scrollNeeded({ top: 1000, left: 0, width: 300, height: 80 }, 230, 664, 80)).toBe(914);
    expect(scrollNeeded({ top: -200, left: 0, width: 300, height: 80 }, 230, 664, 80)).toBeLessThan(0);
  });

  it("settles after scrolling, also for tall targets", () => {
    expect(scrollNeeded({ top: 86, left: 0, width: 300, height: 3000 }, 230, 664, 80)).toBe(0);
  });
});
