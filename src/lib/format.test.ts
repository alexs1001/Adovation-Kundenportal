import { describe, expect, it } from "vitest";
import { formatCurrency, formatPercent, formatRelative, parseDecimal, telHref } from "./format";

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
    // The "(0)" must not be dialled after the country code.
    expect(telHref("+49 (0)170 / 123-4567")).toBe("tel:+491701234567");
    expect(telHref("+49 (0) 6074 12345")).toBe("tel:+49607412345");
    expect(telHref("0170 1234567")).toBe("tel:01701234567");
    expect(telHref("06074 (0) 123")).toBe("tel:060740123");
  });

  it("parses amounts the way German users type them", () => {
    expect(parseDecimal("12500")).toBe(12500);
    expect(parseDecimal("12.500")).toBe(12500);
    expect(parseDecimal("1.250.000")).toBe(1250000);
    expect(parseDecimal("12.500,50")).toBe(12500.5);
    expect(parseDecimal("12500,50")).toBe(12500.5);
    expect(parseDecimal(" 12 500 € ")).toBe(12500);
    // Previously read as 1.250.050 €: the decimal point was dropped.
    expect(parseDecimal("12500.50")).toBe(12500.5);
    expect(parseDecimal("12.5")).toBe(12.5);
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal("abc")).toBeNull();
    expect(parseDecimal("1,2,3")).toBeNull();
    expect(parseDecimal("12.50,00")).toBeNull();
  });
});
