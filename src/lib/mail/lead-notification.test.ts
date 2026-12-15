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

  it("adds status links when given, after the portal button", () => {
    const mail = renderLeadNotification(
      { id: "x", name: "Max", phone: "0170 1", email: null, postal_code: null, fields: {} },
      config,
      "https://portal.adovation.de",
      [
        { label: "Kontaktiert", url: "https://portal.adovation.de/l/abc.def" },
        { label: "Kein Interesse", url: "https://portal.adovation.de/l/ghi&x" },
      ],
    );
    expect(mail.text).toContain(
      "Lead im Portal öffnen: https://portal.adovation.de/leads/x\n\nStatus direkt setzen:\nKontaktiert: https://portal.adovation.de/l/abc.def\nKein Interesse: https://portal.adovation.de/l/ghi&x\n\nViele Grüße",
    );
    expect(mail.html).toContain('href="https://portal.adovation.de/l/ghi&amp;x"');
    expect(mail.html.indexOf("Status direkt setzen")).toBeGreaterThan(
      mail.html.indexOf("Lead im Portal öffnen"),
    );
  });

  it("has no status block without links", () => {
    const mail = renderLeadNotification(
      { id: "x", name: "Max", phone: "1", email: null, postal_code: null, fields: {} },
      config,
      "https://p",
    );
    expect(mail.text).not.toContain("Status direkt setzen");
    expect(mail.html).not.toContain("Status direkt setzen");
  });
});
