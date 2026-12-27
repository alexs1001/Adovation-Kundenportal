import { toCsv, type CsvCell } from "@/lib/csv";
import type { Json, Tables } from "@/lib/database.types";
import { parseFieldConfig } from "@/lib/field-config";
import { STATUS_LABELS } from "./constants";
import { leadOrigin, type OriginLead } from "./origin";

export type ExportLead = Tables<"leads"> &
  OriginLead & { clients: { name: string; field_config: Json } | null };

const berlin = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const formatTimestamp = (iso: string | null) => (iso ? berlin.format(new Date(iso)).replace(",", "") : "");

/**
 * One row per lead. Extra fields become columns, labelled as in the client's
 * field configuration; with several clients the columns are merged by label.
 */
export function leadsToCsv(leads: ExportLead[], opts: { admin: boolean }): string {
  const extraColumns: { label: string; keys: Set<string> }[] = [];
  const byLabel = new Map<string, { label: string; keys: Set<string> }>();
  for (const lead of leads) {
    for (const field of parseFieldConfig(lead.clients?.field_config)) {
      let column = byLabel.get(field.label);
      if (!column) {
        column = { label: field.label, keys: new Set() };
        byLabel.set(field.label, column);
        extraColumns.push(column);
      }
      column.keys.add(field.key);
    }
  }

  const header: CsvCell[] = [
    "Eingang",
    ...(opts.admin ? ["Kunde"] : []),
    "Name",
    "Telefon",
    "E-Mail",
    "PLZ",
    ...extraColumns.map((c) => c.label),
    "Status",
    "Auftragswert",
    "Abgeschlossen",
    "Kampagne",
    "Quelle",
    "Medium",
    "UTM-Kampagne",
    "Suchbegriff",
    "Landingpage",
    "GCLID",
    ...(opts.admin ? ["Test-Lead", "Lead-ID"] : []),
  ];

  const rows = leads.map((lead): CsvCell[] => {
    const fields =
      lead.fields && typeof lead.fields === "object" && !Array.isArray(lead.fields)
        ? (lead.fields as Record<string, Json>)
        : {};
    const extra = extraColumns.map((column) => {
      for (const key of column.keys) {
        const value = fields[key];
        if (typeof value === "string" || typeof value === "number") return value;
      }
      return null;
    });
    return [
      formatTimestamp(lead.created_at),
      ...(opts.admin ? [lead.clients?.name ?? ""] : []),
      lead.name,
      lead.phone,
      lead.email,
      lead.postal_code,
      ...extra,
      STATUS_LABELS[lead.status],
      lead.deal_value === null ? null : Number(lead.deal_value),
      formatTimestamp(lead.closed_at),
      leadOrigin(lead)?.name ?? null,
      lead.utm_source,
      lead.utm_medium,
      lead.utm_campaign,
      lead.utm_term,
      lead.landing_page,
      lead.gclid,
      ...(opts.admin ? [lead.is_test ? "ja" : "nein", lead.id] : []),
    ];
  });

  return toCsv([header, ...rows]);
}

/** "leads-abdichtung-muster-2026-12-16.csv" */
export function exportFileName(slug: string | null, now: Date = new Date()): string {
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(now);
  return `leads-${slug ? `${slug}-` : ""}${day}.csv`;
}
