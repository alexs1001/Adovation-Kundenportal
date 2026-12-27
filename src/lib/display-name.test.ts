import { describe, expect, it } from "vitest";
import { displayNameOf, firstName, greeting } from "./display-name";

describe("displayNameOf", () => {
  it("prefers the name the user chose", () => {
    expect(displayNameOf({ display_name: " Tom " }, "Thomas Müller")).toBe("Tom");
    expect(displayNameOf({ display_name: "" }, "Thomas Müller")).toBe("Thomas Müller");
    expect(displayNameOf({ display_name: 5 }, null)).toBeNull();
    expect(displayNameOf(undefined, "  ")).toBeNull();
  });
});

describe("firstName", () => {
  it.each([
    ["Thomas Müller", "Thomas"],
    ["Dr. Thomas Müller", "Thomas"],
    ["Dipl.-Ing. Anna Berg", "Anna"],
    ["Herr Dr. Kurt Lang", "Kurt"],
    ["Müller, Thomas", "Thomas"],
    ["Anna-Lena Berg", "Anna-Lena"],
    ["info@firma.de", null],
    ["", null],
    [null, null],
  ])("%s → %s", (name, expected) => expect(firstName(name)).toBe(expected));
});

describe("greeting", () => {
  it("follows Berlin time", () => {
    expect(greeting(new Date("2026-12-26T06:00:00Z"))).toBe("Guten Morgen"); // 7:00
    expect(greeting(new Date("2026-07-26T09:00:00Z"))).toBe("Guten Tag"); // 11:00 (DST)
    expect(greeting(new Date("2026-12-26T17:00:00Z"))).toBe("Guten Abend"); // 18:00
    expect(greeting(new Date("2026-12-26T02:00:00Z"))).toBe("Guten Abend");
  });
});
