import { describe, expect, it } from "vitest";
import { exportFileName, leadsToCsv, type ExportLead } from "./export";

const base: ExportLead = {
  id: "20000000-0000-4000-a000-0000000000a1",
  client_id: "10000000-0000-4000-a000-00000000000a",
  created_at: "2026-12-15T09:05:00Z",
  name: "Max Muster",
  phone: "0170 1234567",
  email: "max@example.de",
  postal_code: "63128",
  fields: { gebaeudetyp: "Einfamilienhaus", problem: "Feuchter Keller; seit Jahren" },
  status: "won",
  deal_value: 12500.5,
  closed_at: "2026-12-16T10:00:00Z",
  landing_page: "https://example.de/keller",
  campaign: "abdichtung-keller",
  utm_source: "google",
  utm_medium: "cpc",
  utm_campaign: "Keller",
  utm_term: "keller abdichten",
  utm_content: null,
  gclid: "abc",
  external_id: null,
  is_test: false,
  follow_up_on: null,
  follow_up_note: null,
  site_id: null,
  tracking_sites: null,
  clients: {
    name: "Abdichtung Muster GmbH",
    field_config: [
      { key: "gebaeudetyp", label: "Gebäudetyp", type: "text", required: false },
      { key: "problem", label: "Problem", type: "text", required: false },
    ],
  },
};

const lines = (csv: string) => csv.replace(/^﻿/, "").trimEnd().split("\r\n");

describe("leadsToCsv", () => {
  it("writes labelled extra fields, German status and Berlin times", () => {
    const [header, row] = lines(leadsToCsv([base], { admin: false }));
    expect(header).toBe(
      "Eingang;Name;Telefon;E-Mail;PLZ;Gebäudetyp;Problem;Status;Auftragswert;Abgeschlossen;Kampagne;Quelle;Medium;UTM-Kampagne;Suchbegriff;Landingpage;GCLID",
    );
    expect(row).toBe(
      '15.12.2026 10:05;Max Muster;0170 1234567;max@example.de;63128;Einfamilienhaus;"Feuchter Keller; seit Jahren";Auftrag;12500,5;16.12.2026 11:00;abdichtung-keller;google;cpc;Keller;keller abdichten;https://example.de/keller;abc',
    );
  });

  it("adds client, test flag and id for admins and merges columns by label", () => {
    const other: ExportLead = {
      ...base,
      id: "x",
      status: "new",
      deal_value: null,
      closed_at: null,
      fields: { dachart: "Flachdach", art: "Altbau" },
      clients: {
        name: "Dachbau",
        field_config: [
          { key: "dachart", label: "Dachart", type: "text", required: false },
          { key: "art", label: "Gebäudetyp", type: "text", required: false },
        ],
      },
    };
    const [header, , row2] = lines(leadsToCsv([base, other], { admin: true }));
    expect(header.split(";").slice(0, 9)).toEqual([
      "Eingang",
      "Kunde",
      "Name",
      "Telefon",
      "E-Mail",
      "PLZ",
      "Gebäudetyp",
      "Problem",
      "Dachart",
    ]);
    const cells = row2.split(";");
    expect(cells[1]).toBe("Dachbau");
    expect(cells[6]).toBe("Altbau");
    expect(cells[7]).toBe("");
    expect(cells[8]).toBe("Flachdach");
    expect(cells.at(-2)).toBe("nein");
    expect(cells.at(-1)).toBe("x");
  });

  it("writes only the header when there are no leads", () => {
    expect(lines(leadsToCsv([], { admin: false }))).toHaveLength(1);
  });
});

describe("exportFileName", () => {
  it("uses the Berlin date", () => {
    expect(exportFileName("abdichtung-muster", new Date("2026-12-15T23:30:00Z"))).toBe(
      "leads-abdichtung-muster-2026-12-16.csv",
    );
    expect(exportFileName(null, new Date("2026-12-15T12:00:00Z"))).toBe("leads-2026-12-15.csv");
  });
});
