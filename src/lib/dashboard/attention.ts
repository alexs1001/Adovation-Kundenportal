import type { LeadStatus } from "@/lib/database.types";
import { isOpenStatus } from "@/lib/leads/follow-up";
import { berlinToday } from "@/lib/tracking/range";

/** What needs the user's attention. Pure rules, the queries are in queries.ts. */

/** Without a call after a day a lead has usually talked to someone else. */
export const OVERDUE_AFTER_HOURS = 24;
/** No news on an open lead for this long: time to follow up. */
export const STALE_AFTER_DAYS: Partial<Record<LeadStatus, number>> = { contacted: 7, appointment: 14 };

export type AttentionReason = "follow_up" | "follow_up_late" | "new" | "overdue" | "stale" | "no_value";

export interface AttentionLead {
  id: string;
  title: string;
  phone: string | null;
  /** What to do or what the lead asked for. */
  problem: string | null;
  clientName: string | null;
  status: LeadStatus;
  reason: AttentionReason;
  /** Since when, as text, formatted on the server. */
  since: string;
}

export interface OpenLead {
  status: LeadStatus;
  createdAt: string;
  /** Latest entry in the history, if any. */
  lastEventAt: string | null;
  dealValue: number | null;
  /** Berlin day of the follow-up, if one is planned. */
  followUpOn: string | null;
}

export function attentionReason(lead: OpenLead, now: Date): AttentionReason | null {
  const hoursSince = (iso: string) => (now.getTime() - Date.parse(iso)) / 3_600_000;
  // A planned day decides alone: before it nobody has to do anything.
  if (lead.followUpOn && isOpenStatus(lead.status)) {
    const today = berlinToday(now);
    if (lead.followUpOn > today) return null;
    return lead.followUpOn === today ? "follow_up" : "follow_up_late";
  }
  if (lead.status === "new") return hoursSince(lead.createdAt) >= OVERDUE_AFTER_HOURS ? "overdue" : "new";
  if (lead.status === "won") return lead.dealValue === null ? "no_value" : null;
  const days = STALE_AFTER_DAYS[lead.status];
  if (days === undefined) return null;
  return hoursSince(lead.lastEventAt ?? lead.createdAt) >= days * 24 ? "stale" : null;
}
