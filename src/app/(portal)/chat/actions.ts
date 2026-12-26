"use server";

import { z } from "zod";
import { requireAdmin, requireSession } from "@/lib/auth";
import { BODY_MAX, CHANNEL_NAME_MAX, CHAT_EMOJIS } from "@/lib/chat/chat";
import { removeChatFiles } from "@/lib/chat/files";
import { DEMO_NOTICE } from "@/lib/demo/mode";
import { createClient } from "@/lib/supabase/server";

export type ChatActionResult = { ok: true; id?: string } | { ok: false; error: string };

const failed = (event: string, code: string | undefined, error: string): ChatActionResult => {
  console.error(JSON.stringify({ event, code: code ?? null }));
  return { ok: false, error };
};

export async function editMessageAction(id: string, body: string): Promise<ChatActionResult> {
  if ((await requireSession()).demo) return { ok: false, error: DEMO_NOTICE };
  const parsed = z.object({ id: z.uuid(), body: z.string().trim().max(BODY_MAX) }).safeParse({ id, body });
  if (!parsed.success) return { ok: false, error: `Höchstens ${BODY_MAX} Zeichen pro Nachricht.` };
  const supabase = await createClient();
  const { error } = await supabase.rpc("chat_edit", { p_id: parsed.data.id, p_body: parsed.data.body });
  // 23514: neither text nor file would be left.
  if (error?.code === "23514") return { ok: false, error: "Die Nachricht ist leer." };
  if (error) return failed("chat_edit_failed", error.code, "Die Änderung konnte nicht gespeichert werden.");
  return { ok: true };
}

export async function deleteMessageAction(id: string): Promise<ChatActionResult> {
  if ((await requireSession()).demo) return { ok: false, error: DEMO_NOTICE };
  const messageId = z.uuid().parse(id);
  const supabase = await createClient();
  const { data: message } = await supabase
    .from("chat_messages")
    .select("channel_id")
    .eq("id", messageId)
    .maybeSingle();
  const { data: fileKey, error } = await supabase.rpc("chat_delete", { p_id: messageId });
  if (error) return failed("chat_delete_failed", error.code, "Die Nachricht konnte nicht gelöscht werden.");
  if (fileKey && message) {
    // The message no longer leads to the file; a leftover is logged, not shown to the user.
    await removeChatFiles([{ channelId: message.channel_id, key: fileKey }]).catch((e) =>
      console.error(JSON.stringify({ event: "chat_file_left_behind", error: String(e).slice(0, 200) })),
    );
  }
  return { ok: true };
}

export async function reactAction(id: string, emoji: string): Promise<ChatActionResult> {
  if ((await requireSession()).demo) return { ok: false, error: DEMO_NOTICE };
  const parsed = z.object({ id: z.uuid(), emoji: z.enum(CHAT_EMOJIS) }).parse({ id, emoji });
  const supabase = await createClient();
  const { error } = await supabase.rpc("chat_react", { p_message_id: parsed.id, p_emoji: parsed.emoji });
  if (error)
    return failed("chat_react_failed", error.code, "Das hat nicht geklappt. Bitte erneut versuchen.");
  return { ok: true };
}

const channelName = z
  .string()
  .trim()
  .transform((name) => name.replace(/^#\s*/, ""))
  .pipe(z.string().min(1, "Bitte einen Namen eintragen").max(CHANNEL_NAME_MAX, "Höchstens 40 Zeichen"));

const NAME_TAKEN = "Diesen Kanal gibt es bei dem Kunden schon.";

export async function createChannelAction(clientId: string, name: string): Promise<ChatActionResult> {
  await requireAdmin();
  const parsed = channelName.safeParse(name);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chat_channels")
    .insert({ client_id: z.uuid().parse(clientId), name: parsed.data })
    .select("id")
    .single();
  if (error?.code === "23505") return { ok: false, error: NAME_TAKEN };
  if (error)
    return failed("chat_channel_create_failed", error.code, "Der Kanal konnte nicht angelegt werden.");
  return { ok: true, id: data.id };
}

export async function renameChannelAction(id: string, name: string): Promise<ChatActionResult> {
  await requireAdmin();
  const parsed = channelName.safeParse(name);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const supabase = await createClient();
  const { error } = await supabase
    .from("chat_channels")
    .update({ name: parsed.data })
    .eq("id", z.uuid().parse(id));
  if (error?.code === "23505") return { ok: false, error: NAME_TAKEN };
  if (error)
    return failed("chat_channel_rename_failed", error.code, "Der Name konnte nicht geändert werden.");
  return { ok: true };
}

/** Archived channels stay readable; nobody can write until they are opened again. */
export async function archiveChannelAction(id: string, archived: boolean): Promise<ChatActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("chat_channels")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", z.uuid().parse(id))
    .eq("is_default", false);
  if (error) return failed("chat_channel_archive_failed", error.code, "Das hat nicht geklappt.");
  return { ok: true };
}
