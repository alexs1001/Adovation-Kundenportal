import { describe, expect, it } from "vitest";
import { formatDuration, formatMonthLong, formatMonthShort } from "./format";

describe("formatDuration", () => {
  it("uses the largest sensible unit", () => {
    expect(formatDuration(null)).toBe("–");
    expect(formatDuration(0)).toBe("1 Min.");
    expect(formatDuration(42)).toBe("42 Min.");
    expect(formatDuration(150)).toBe("3 Std.");
    expect(formatDuration(60 * 50)).toBe("2 Tage");
  });
});

describe("month labels", () => {
  it("formats German month names", () => {
    expect(formatMonthShort("2026-12-01")).toBe("Dez");
    expect(formatMonthLong("2026-03-01")).toBe("März 2026");
  });
});
