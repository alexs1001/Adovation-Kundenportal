import type { LeadStatus } from "@/lib/database.types";

export const LEAD_STATUSES = [
  "new",
  "contacted",
  "appointment",
  "won",
  "lost",
  "invalid",
] as const satisfies readonly LeadStatus[];

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "Neu",
  contacted: "Kontaktiert",
  appointment: "Termin",
  won: "Auftrag",
  lost: "Kein Auftrag",
  invalid: "Ungültig",
};

/** Tailwind classes for status badges. The dot uses the text color. */
export const STATUS_STYLES: Record<LeadStatus, string> = {
  new: "bg-accent-soft text-accent-text",
  contacted: "bg-info-soft text-info",
  appointment: "bg-warn-soft text-warn",
  won: "bg-ok-soft text-ok",
  lost: "bg-subtle text-muted",
  invalid: "bg-subtle text-muted line-through",
};

export function isLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === "string" && (LEAD_STATUSES as readonly string[]).includes(value);
}
