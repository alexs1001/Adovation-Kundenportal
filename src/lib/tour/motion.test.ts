import { describe, expect, it } from "vitest";
import { follow, spring } from "./motion";

const run = (fps: number, seconds: number) => {
  const s = spring(0);
  const way: number[] = [];
  for (let i = 0; i < fps * seconds; i++) way.push(follow(s, 100, 1 / fps));
  return way;
};

describe("follow", () => {
  it("arrives exactly, without overshooting", () => {
    const way = run(60, 1.2);
    expect(way.at(-1)).toBe(100);
    expect(Math.max(...way)).toBe(100);
  });

  it("looks the same at every frame rate", () => {
    expect(run(120, 0.2).at(-1)).toBeCloseTo(run(60, 0.2).at(-1)!, 6);
  });

  it("does not jump after a long frame", () => {
    const s = spring(0);
    follow(s, 100, 2);
    expect(s.x).toBeLessThan(15);
  });

  it("keeps its speed when the goal moves", () => {
    const s = spring(0);
    for (let i = 0; i < 6; i++) follow(s, 100, 1 / 60);
    const speed = s.v;
    follow(s, 130, 1 / 60);
    expect(s.v).toBeGreaterThan(speed * 0.8);
  });
});
