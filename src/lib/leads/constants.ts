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

/** Tailwind classes for status badges. */
export const STATUS_STYLES: Record<LeadStatus, string> = {
  new: "bg-accent text-white",
  contacted: "bg-sky-50 text-sky-800",
  appointment: "bg-amber-50 text-amber-800",
  won: "bg-emerald-50 text-emerald-800",
  lost: "bg-zinc-100 text-zinc-600",
  invalid: "bg-zinc-100 text-zinc-400 line-through",
};

export function isLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === "string" && (LEAD_STATUSES as readonly string[]).includes(value);
}
