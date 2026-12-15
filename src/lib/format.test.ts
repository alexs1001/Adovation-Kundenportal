import { describe, expect, it } from "vitest";
import { formatCurrency, formatPercent, formatRelative, telHref } from "./format";

describe("format", () => {
  it("formats currency and percentages the German way", () => {
    // Intl uses non-breaking spaces before the unit.
    const plain = (s: string) => s.replace(/\s/g, " ");
    expect(plain(formatCurrency(12500))).toBe("12.500,00 €");
    expect(plain(formatPercent(1, 3))).toBe("33 %");
    expect(formatPercent(0, 0)).toBe("–");
  });

  it("formats relative times", () => {
    const now = new Date("2026-12-15T12:00:00Z");
    expect(formatRelative("2026-12-15T11:55:00Z", now)).toBe("vor 5 Min.");
    expect(formatRelative("2026-12-15T09:00:00Z", now)).toBe("vor 3 Std.");
    expect(formatRelative("2026-12-14T10:00:00Z", now)).toBe("gestern");
    expect(formatRelative("2026-12-01T10:00:00Z", now)).toBe("01.12.2026");
  });

  it("builds tel: links", () => {
    expect(telHref("+49 (0)170 / 123-4567")).toBe("tel:+4901701234567");
  });
});
