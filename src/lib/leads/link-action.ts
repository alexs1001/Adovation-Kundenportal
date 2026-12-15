import "server-only";
import type { LeadStatus } from "@/lib/database.types";
import { parseServerEnv } from "@/lib/env";
import { verifyActionToken, type ActionPayload } from "@/lib/mail/action-links";
import { createAdminClient } from "@/lib/supabase/admin";

export const LINK_NOTE = "Per Link aus der E-Mail";

export type LinkState =
  | { kind: "invalid" }
  | { kind: "ready"; payload: ActionPayload; leadName: string; clientName: string }
  | { kind: "done"; payload: ActionPayload; leadName: string; current: LeadStatus }
  | { kind: "stale"; payload: ActionPayload; leadName: string; current: LeadStatus };

function secret(): string | null {
  return parseServerEnv(process.env, ["MAIL_LINK_SECRET"]).MAIL_LINK_SECRET ?? null;
}

/** Checks a link token against the lead's current status. Uses the service role: the visitor is not logged in. */
export async function inspectLinkToken(token: string): Promise<LinkState> {
  const key = secret();
  const payload = key ? verifyActionToken(token, key) : null;
  if (!payload) return { kind: "invalid" };

  const db = createAdminClient();
  const { data: lead } = await db
    .from("leads")
    .select("name, status, clients(name)")
    .eq("id", payload.leadId)
    .maybeSingle();
  if (!lead) return { kind: "invalid" };

  const leadName = lead.name || "Ohne Namen";
  if (lead.status === payload.status) return { kind: "done", payload, leadName, current: lead.status };
  if (lead.status !== payload.fromStatus) return { kind: "stale", payload, leadName, current: lead.status };
  return { kind: "ready", payload, leadName, clientName: lead.clients?.name ?? "" };
}

/** Applies the status from a valid, unused link. Returns false if the link no longer applies. */
export async function applyLinkToken(token: string): Promise<boolean> {
  const state = await inspectLinkToken(token);
  if (state.kind !== "ready") return state.kind === "done";

  const db = createAdminClient();
  const { error } = await db.rpc("set_lead_status", {
    p_lead_id: state.payload.leadId,
    p_status: state.payload.status,
    p_note: LINK_NOTE,
  });
  if (error) throw error;
  return true;
}
