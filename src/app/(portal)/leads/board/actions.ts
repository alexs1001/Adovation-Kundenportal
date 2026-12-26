"use server";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { LEAD_STATUSES } from "@/lib/leads/constants";
import { createClient } from "@/lib/supabase/server";
import { setLeadStatus, type ActionState } from "../actions";

const moveSchema = z.object({
  leadId: z.uuid(),
  from: z.enum(LEAD_STATUSES),
  to: z.enum(LEAD_STATUSES),
  /** As typed by the user; parsed in setLeadStatus. */
  dealValue: z.string().max(40),
});

/**
 * Moves a card to another status. `from` is the column the user saw it in: a board
 * can be open for hours, so a lead a colleague has moved meanwhile stays as it is.
 */
export async function moveCard(input: z.infer<typeof moveSchema>): Promise<ActionState> {
  await requireSession();
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return { error: "Der Lead konnte nicht verschoben werden." };
  const { leadId, from, to, dealValue } = parsed.data;

  const supabase = await createClient();
  const { data: lead } = await supabase.from("leads").select("status").eq("id", leadId).maybeSingle();
  if (!lead) return { error: "Diesen Lead gibt es nicht mehr." };
  if (lead.status !== from)
    return { error: "Jemand hat den Lead inzwischen geändert. Sie sehen jetzt den aktuellen Stand." };

  const form = new FormData();
  form.set("leadId", leadId);
  form.set("status", to);
  form.set("dealValue", dealValue);
  return setLeadStatus({}, form);
}
