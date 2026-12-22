import type { LeadStatus } from "@/lib/database.types";

export interface FilterValues {
  status: LeadStatus | "open" | "all";
  period: "7" | "30" | "month" | "all";
  q: string;
  clientId: string | null;
  showTests: boolean;
}

/** The list, or the pipeline board. The board shows every status, so it has no status filter or pages. */
export type LeadView = "list" | "board";

/** URL of the lead list or board for the given filters (shared by server and client). */
export function filtersToHref(f: FilterValues, page = 1, view: LeadView = "list") {
  const p = new URLSearchParams();
  if (view === "list" && f.status !== "open") p.set("status", f.status);
  if (f.period !== "all") p.set("period", f.period);
  if (f.q) p.set("q", f.q);
  if (f.clientId) p.set("client", f.clientId);
  if (f.showTests) p.set("tests", "1");
  if (view === "list" && page > 1) p.set("page", String(page));
  const s = p.toString();
  const path = view === "board" ? "/leads/board" : "/leads";
  return s ? `${path}?${s}` : path;
}
