import { describe, expect, it } from "vitest";
import { known, niceMax, resample, smoothPath } from "./chart";

describe("chart geometry", () => {
  it("rounds the axis up to clean, even numbers", () => {
    expect([0, 1, 3, 5, 11, 100, 101, 13_400].map(niceMax)).toEqual([2, 2, 4, 6, 12, 100, 120, 16_000]);
  });

  it("resamples between ranges of different length", () => {
    expect(resample([0, 10], 3)).toEqual([0, 5, 10]);
    expect(resample([], 2)).toEqual([0, 0]);
    expect(resample([1, 2, 3], 1)).toEqual([1]);
  });

  it("draws no peak that is not in the data", () => {
    const ys = [0, 0, 10, 0, 0].map((y, i) => [i * 10, y] as const);
    const numbers = smoothPath(ys)
      .match(/-?[\d.]+,-?[\d.]+/g)!
      .map((p) => Number(p.split(",")[1]));
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(10);
  });

  it("stops at the first value that has not happened yet", () => {
    expect(known([1, 0, null, null])).toEqual([1, 0]);
    expect(known([1, 2])).toEqual([1, 2]);
  });
});
