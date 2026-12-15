import { describe, expect, it } from "vitest";
import { fieldConfigSchema, parseFieldConfig, validateFields, type FieldConfig } from "./field-config";

const config: FieldConfig = [
  { key: "gebaeudetyp", label: "Gebäudetyp", type: "text", required: false },
  {
    key: "eigentum",
    label: "Eigentumsverhältnis",
    type: "select",
    required: true,
    options: ["Eigentümer", "Mieter"],
  },
  { key: "flaeche", label: "Fläche", type: "number", required: false },
];

describe("validateFields", () => {
  it("keeps known fields, drops unknown ones and coerces numbers", () => {
    const result = validateFields(config, {
      gebaeudetyp: " Einfamilienhaus ",
      eigentum: "Eigentümer",
      flaeche: "120,5",
      unbekannt: "weg damit",
    });
    expect(result).toEqual({
      ok: true,
      values: { gebaeudetyp: "Einfamilienhaus", eigentum: "Eigentümer", flaeche: 120.5 },
    });
  });

  it("reports missing required fields, bad numbers and invalid options", () => {
    expect(validateFields(config, { flaeche: "viel" })).toEqual({
      ok: false,
      errors: { eigentum: "Pflichtfeld fehlt", flaeche: "Muss eine Zahl sein" },
    });
    expect(validateFields(config, { eigentum: "Pächter" })).toEqual({
      ok: false,
      errors: { eigentum: "Ungültige Auswahl" },
    });
  });

  it("reads German thousands separators in number fields", () => {
    // "1.200" (m²) used to be stored as 1.2.
    expect(validateFields(config, { eigentum: "Mieter", flaeche: "1.200" })).toEqual({
      ok: true,
      values: { eigentum: "Mieter", flaeche: 1200 },
    });
  });

  it("rejects overly long text and objects", () => {
    const result = validateFields(config, { eigentum: "Mieter", gebaeudetyp: "x".repeat(1001) });
    expect(result.ok).toBe(false);
    expect(validateFields(config, { eigentum: "Mieter", gebaeudetyp: { a: 1 } }).ok).toBe(false);
  });
});

describe("field config schema", () => {
  it("rejects duplicate keys and selects without options", () => {
    const result = fieldConfigSchema.safeParse([
      { key: "a", label: "A" },
      { key: "a", label: "A2" },
      { key: "b", label: "B", type: "select" },
    ]);
    expect(result.success).toBe(false);
  });

  it("parses stored config leniently", () => {
    expect(parseFieldConfig([{ key: "ok", label: "OK" }, { key: "Bad Key", label: "x" }, 42])).toEqual([
      { key: "ok", label: "OK", type: "text", required: false },
    ]);
    expect(parseFieldConfig(null)).toEqual([]);
  });
});
