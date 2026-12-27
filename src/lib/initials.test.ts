import { describe, expect, it } from "vitest";
import { initials } from "./initials";

describe("initials", () => {
  it.each([
    ["Abdichtung Muster GmbH", "AM"],
    ["Adovation", "AD"],
    ["Adovation (Website adovation.de)", "AD"],
    ["Demo Abdichtung (Beispieldaten)", "DA"],
    ["Adovation (offen", "AD"],
    ["Müller & Söhne", "MS"],
    ["„Dach“ Österreich", "DÖ"],
    ["- Bau -", "BA"],
    ["(Nur Klammer)", "NK"],
    ["+49 170 1234567", "41"],
    ["X", "X"],
    ["  ", "–"],
  ])("%s → %s", (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
