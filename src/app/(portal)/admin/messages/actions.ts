"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { linkAddress, messageSchema } from "@/lib/messages";
import { createClient } from "@/lib/supabase/server";

export type MessageInput = z.input<typeof messageSchema>;
export interface SendState {
  error?: string;
  fieldErrors?: Partial<Record<keyof MessageInput, string>>;
}

export async function sendMessageAction(input: MessageInput): Promise<SendState> {
  await requireAdmin();
  const parsed = messageSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: SendState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      fieldErrors[issue.path[0] as keyof MessageInput] ??= issue.message;
    }
    return { fieldErrors };
  }
  const m = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_message", {
    p_title: m.title,
    p_body: m.body,
    p_link_label: m.linkLabel || null,
    p_link_url: linkAddress(m.linkUrl),
    p_client_ids: m.audience === "all" ? null : m.clientIds,
  });
  if (error) {
    console.error(JSON.stringify({ event: "message_send_failed", code: error.code ?? null }));
    return {
      error:
        error.code === "22023"
          ? "Es gibt keinen Kunden, an den die Ankündigung gehen könnte."
          : "Die Ankündigung konnte nicht gesendet werden. Bitte erneut versuchen.",
    };
  }
  revalidatePath("/admin/messages");
  redirect("/admin/messages?gesendet=1");
}

/** Takes a message back: clients no longer see it anywhere. It stays in the admin list. */
export async function withdrawMessageAction(formData: FormData) {
  await requireAdmin();
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createClient();
  const { error } = await supabase
    .from("messages")
    .update({ withdrawn_at: new Date().toISOString() })
    .eq("id", id)
    .is("withdrawn_at", null);
  if (error) throw error;
  revalidatePath("/admin/messages");
}
