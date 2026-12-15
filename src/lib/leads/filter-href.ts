import type { LeadStatus } from "@/lib/database.types";

export interface FilterValues {
  status: LeadStatus | "open" | "all";
  period: "7" | "30" | "month" | "all";
  q: string;
  clientId: string | null;
  showTests: boolean;
}

/** URL of the lead list for the given filters (shared by server and client). */
export function filtersToHref(f: FilterValues, page = 1) {
  const p = new URLSearchParams();
  if (f.status !== "open") p.set("status", f.status);
  if (f.period !== "all") p.set("period", f.period);
  if (f.q) p.set("q", f.q);
  if (f.clientId) p.set("client", f.clientId);
  if (f.showTests) p.set("tests", "1");
  if (page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `/leads?${s}` : "/leads";
}
