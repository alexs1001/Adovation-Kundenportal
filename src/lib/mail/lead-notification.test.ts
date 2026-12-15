import { describe, expect, it } from "vitest";
import type { FieldConfig } from "@/lib/field-config";
import { renderLeadNotification } from "./lead-notification";

const config: FieldConfig = [
  { key: "gebaeudetyp", label: "Gebäudetyp", type: "text", required: false },
  { key: "eigentum", label: "Eigentumsverhältnis", type: "text", required: false },
  { key: "problem", label: "Problem", type: "text", required: false },
  { key: "auftreten", label: "Auftreten des Problems", type: "text", required: false },
  { key: "kostenuebernahme", label: "Kostenübernahme", type: "text", required: false },
];

describe("renderLeadNotification", () => {
  it("renders the known format with all fields", () => {
    const mail = renderLeadNotification(
      {
        id: "abc",
        name: "Max Muster",
        phone: "0170 1234567",
        email: "max@example.de",
        postal_code: "63128",
        fields: {
          gebaeudetyp: "Einfamilienhaus",
          eigentum: "Eigentümer",
          problem: "Feuchter Keller",
          auftreten: "Seit Monaten",
          kostenuebernahme: "Selbst",
        },
      },
      config,
      "https://portal.adovation.de/",
    );
    expect(mail.subject).toBe("Neuer Lead über das Adovation-System");
    expect(mail.text).toBe(
      [
        "Hallo,",
        "",
        "es ist ein neuer Lead über das Adovation-System eingegangen.",
        "",
        "Lead-Details:",
        "Name: Max Muster",
        "Telefonnummer: 0170 1234567",
        "E-Mail: max@example.de",
        "Postleitzahl: 63128",
        "Gebäudetyp: Einfamilienhaus",
        "Eigentumsverhältnis: Eigentümer",
        "Problem: Feuchter Keller",
        "Auftreten des Problems: Seit Monaten",
        "Kostenübernahme: Selbst",
        "",
        "Bitte nehmen Sie zeitnah Kontakt mit dem Interessenten auf.",
        "Lead im Portal öffnen: https://portal.adovation.de/leads/abc",
        "",
        "Viele Grüße",
        "Adovation Lead System",
      ].join("\n"),
    );
    expect(mail.html).toContain('href="tel:01701234567"');
    expect(mail.html).toContain('href="mailto:max@example.de"');
    expect(mail.html).toContain("Lead im Portal öffnen");
  });

  it("leaves out fields the lead does not have", () => {
    const mail = renderLeadNotification(
      {
        id: "x",
        name: null,
        phone: "0170 1234567",
        email: null,
        postal_code: "",
        fields: { problem: "Schimmel" },
      },
      config,
      "https://portal.adovation.de",
    );
    expect(mail.text).not.toMatch(/^Name:/m);
    expect(mail.text).not.toMatch(/^E-Mail:/m);
    expect(mail.text).not.toMatch(/^Postleitzahl:/m);
    expect(mail.text).not.toMatch(/^Gebäudetyp:/m);
    expect(mail.text).toMatch(/^Problem: Schimmel$/m);
    expect(mail.html).not.toContain("Gebäudetyp");
  });

  it("escapes HTML from lead input", () => {
    const mail = renderLeadNotification(
      {
        id: "x",
        name: '<script>alert("x")</script>',
        phone: null,
        email: "a@b.de",
        postal_code: null,
        fields: { problem: "<b>fett</b> & so" },
      },
      config,
      "https://portal.adovation.de",
    );
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    expect(mail.html).toContain("&lt;b&gt;fett&lt;/b&gt; &amp; so");
  });
});
