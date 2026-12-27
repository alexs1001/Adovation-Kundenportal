"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin, requireSession } from "@/lib/auth";
import { DEMO_NOTICE } from "@/lib/demo/mode";
import { parseDecimal } from "@/lib/format";
import { LEAD_STATUSES } from "@/lib/leads/constants";
import { FOLLOW_UP_NOTE_MAX, isValidFollowUpDay } from "@/lib/leads/follow-up";
import { createClient } from "@/lib/supabase/server";
import { addDays, berlinToday } from "@/lib/tracking/range";

export interface ActionState {
  error?: string;
  ok?: boolean;
  /** Nothing went wrong, but nothing was saved either (demo). */
  notice?: string;
}

const uuid = z.uuid();

/** Every page that shows the lead or counts it. */
function revalidateLead(leadId: string) {
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/leads");
  revalidatePath("/leads/board");
  revalidatePath("/heute");
  revalidatePath("/dashboard");
}

const statusSchema = z.object({
  leadId: uuid,
  status: z.enum(LEAD_STATUSES),
  dealValue: z
    .string()
    .transform((v, ctx) => {
      if (v.trim() === "") return null;
      const num = parseDecimal(v);
      if (num === null) {
        ctx.addIssue({ code: "custom", message: "not a number" });
        return z.NEVER;
      }
      return Math.round(num * 100) / 100;
    })
    .pipe(z.number().min(0).max(9_999_999_999).nullable())
    .optional(),
});

export async function setLeadStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const parsed = statusSchema.safeParse({
    leadId: formData.get("leadId"),
    status: formData.get("status"),
    dealValue: formData.get("dealValue") ?? undefined,
  });
  if (!parsed.success)
    return { error: "Bitte prüfen Sie Ihre Eingabe (Auftragswert als Zahl, z. B. 12500)." };
  if (session.demo) return { notice: DEMO_NOTICE };

  const { leadId, status, dealValue } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_lead_status", {
    p_lead_id: leadId,
    p_status: status,
    p_deal_value: status === "won" ? (dealValue ?? null) : null,
  });
  if (error) return { error: "Status konnte nicht gespeichert werden." };

  revalidateLead(leadId);
  return { ok: true };
}

const followUpSchema = z.object({
  leadId: uuid,
  /** Either a picked day, a number of days from today, or neither to remove the follow-up. */
  day: z.string().max(10),
  inDays: z.coerce.number().int().min(0).max(365).nullable(),
  note: z.string().trim().max(FOLLOW_UP_NOTE_MAX),
});

/** Sets or moves the follow-up of a lead; without a day it is done and removed. */
export async function setFollowUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const parsed = followUpSchema.safeParse({
    leadId: formData.get("leadId"),
    day: formData.get("day") ?? "",
    inDays: formData.get("inDays"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) {
    return { error: `Bitte prüfen Sie Ihre Eingabe (Notiz höchstens ${FOLLOW_UP_NOTE_MAX} Zeichen).` };
  }

  const { leadId, inDays, note } = parsed.data;
  // Counted on the server, so a page left open overnight still means the right day.
  const today = berlinToday();
  const day = inDays !== null ? addDays(today, inDays) : parsed.data.day || null;
  if (day && !isValidFollowUpDay(day, today)) return { error: "Bitte wählen Sie ein Datum ab heute." };
  if (session.demo) return { notice: DEMO_NOTICE };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_lead_follow_up", {
    p_lead_id: leadId,
    p_on: day,
    p_note: day ? note : null,
  });
  if (error) return { error: "Wiedervorlage konnte nicht gespeichert werden." };

  revalidateLead(leadId);
  return { ok: true };
}

const noteSchema = z.object({ leadId: uuid, note: z.string().trim().min(1).max(4000) });

export async function addLeadNote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireSession();
  const parsed = noteSchema.safeParse({ leadId: formData.get("leadId"), note: formData.get("note") });
  if (!parsed.success) return { error: "Bitte geben Sie eine Notiz ein (höchstens 4000 Zeichen)." };
  if (session.demo) return { notice: DEMO_NOTICE };

  const supabase = await createClient();
  const { error } = await supabase.from("lead_events").insert({
    lead_id: parsed.data.leadId,
    type: "note",
    note: parsed.data.note,
    actor: session.userId,
  });
  if (error) return { error: "Notiz konnte nicht gespeichert werden." };

  revalidatePath(`/leads/${parsed.data.leadId}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

/** Admin only: mark or unmark a lead as test lead. */
export async function toggleTestLead(formData: FormData) {
  await requireAdmin();
  const leadId = uuid.parse(formData.get("leadId"));
  const isTest = formData.get("isTest") === "true";
  const supabase = await createClient();
  await supabase.from("leads").update({ is_test: isTest }).eq("id", leadId);
  revalidateLead(leadId);
}

/** Admin only: delete a single lead and its history (Löschkonzept). */
export async function deleteLead(formData: FormData) {
  await requireAdmin();
  const leadId = uuid.parse(formData.get("leadId"));
  if (formData.get("confirm") !== "on") redirect(`/leads/${leadId}?delete=confirm`);
  const supabase = await createClient();
  const { error } = await supabase.from("leads").delete().eq("id", leadId);
  if (error) redirect(`/leads/${leadId}?delete=failed`);
  revalidatePath("/leads");
  revalidatePath("/leads/board");
  revalidatePath("/heute");
  revalidatePath("/dashboard");
  redirect("/leads");
}
