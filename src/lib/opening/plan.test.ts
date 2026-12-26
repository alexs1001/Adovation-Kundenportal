import { describe, expect, it } from "vitest";
import { cursorPosition, GATHER_MS, markPoints, planOpening, swarmPosition, type Piece } from "./plan";

const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const pieces: Piece[] = [
  { kind: "paint", rect: rect(0, 60, 240, 400), parts: [] },
  { kind: "wipe", rect: rect(280, 80, 400, 60), parts: [] },
  { kind: "drag", rect: rect(900, 80, 300, 40), parts: [] },
  {
    kind: "paint",
    rect: rect(280, 200, 900, 150),
    parts: [0, 1, 2].map((i) => rect(280 + i * 300, 200, 300, 150)),
  },
];
const screens = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 664 } };
const homes = markPoints().map((p) => ({ x: 600 + p.x, y: 400 + p.y, accent: p.accent }));

describe("markPoints", () => {
  it("fills both halves of the logo", () => {
    expect(homes.length).toBeGreaterThan(40);
    expect(homes.length).toBeLessThan(90);
    expect(homes.some((h) => h.accent) && homes.some((h) => !h.accent)).toBe(true);
  });
});

describe("swarmPosition", () => {
  it("comes from outside the screen and ends in the logo", () => {
    const view = screens.desktop;
    homes.forEach((home, i) => {
      const start = swarmPosition(home, i, 0, view);
      expect(Math.hypot(start.x - 720, start.y - 450)).toBeGreaterThan(800);
      const end = swarmPosition(home, i, GATHER_MS, view);
      expect(end.x).toBeCloseTo(home.x);
      expect(end.y).toBeCloseTo(home.y);
    });
  });
});

describe.each(Object.entries(screens))("planOpening on a %s", (_, view) => {
  const plan = planOpening(pieces, homes, view);

  it("builds every piece and every row before the cursors leave", () => {
    plan.pieces.forEach((p, i) => {
      expect(p.end).toBeGreaterThan(p.start);
      expect(p.parts).toHaveLength(pieces[i]!.parts.length);
      for (const at of [p.end, ...p.parts]) {
        expect(at).toBeGreaterThan(0);
        expect(at).toBeLessThan(plan.gather);
      }
    });
    expect(plan.end).toBeLessThan(6000);
  });

  it("has a cursor at the corner of a piece when it is finished", () => {
    const corner = { x: 240, y: 460 };
    const near = plan.cursors.some((c) => {
      const at = cursorPosition(c, plan.pieces[0]!.end);
      return Math.hypot(at.x - corner.x, at.y - corner.y) < 1;
    });
    expect(near).toBe(true);
  });

  it("never lets a cursor be in two places", () => {
    for (const c of plan.cursors) {
      c.ways.forEach((way, i) => {
        if (i > 0) expect(way.start).toBeGreaterThanOrEqual(c.ways[i - 1]!.end - 0.001);
      });
      expect(c.gone).toBeLessThanOrEqual(plan.end);
    }
  });

  it("brings dragged pieces in from outside", () => {
    const { x, y } = plan.pieces[2]!.from;
    expect(Math.abs(x) + Math.abs(y)).toBeGreaterThan(40);
  });
});
