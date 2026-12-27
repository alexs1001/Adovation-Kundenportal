import "server-only";
import { randomUUID } from "node:crypto";
import { publicEnv } from "@/lib/env";
import { mailConfigOrNull } from "@/lib/mail/config";
import { sendMail } from "@/lib/mail/resend";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { removeChatFiles, uploadChatFile } from "./files";
import type { NotifyDeps } from "./notify";
import type { SendDeps } from "./send";

const log = (event: string, data: Record<string, string | number | null>) =>
  console.error(JSON.stringify({ event, ...data }));

/** Production wiring: writes as the logged-in user, files with the service role. */
export async function createSendDeps(): Promise<SendDeps> {
  const supabase = await createClient();
  return {
    async canWrite(channelId) {
      // RLS only returns channels the user belongs to.
      const { data, error } = await supabase
        .from("chat_channels")
        .select("archived_at")
        .eq("id", channelId)
        .maybeSingle();
      if (error) throw error;
      return data !== null && data.archived_at === null;
    },
    newKey: () => randomUUID(),
    upload: (channelId, file, bytes) => uploadChatFile(channelId, file.key, file.type, bytes),
    removeFile: (channelId, key) => removeChatFiles([{ channelId, key }]),
    async insert(message) {
      const { data, error } = await supabase.rpc("chat_send", {
        p_id: message.id,
        p_channel_id: message.channelId,
        p_body: message.body,
        p_reply_to: message.replyTo,
        p_file_key: message.file?.key ?? null,
        p_file_name: message.file?.name ?? null,
        p_file_type: message.file?.type ?? null,
        p_file_size: message.file?.size ?? null,
      });
      if (!error) return data ? "ok" : "duplicate";
      if (error.code === "54000") return "rate_limited";
      if (["42501", "55000", "22023", "23505", "23514"].includes(error.code)) return "refused";
      throw new Error(`${error.code}: ${error.message}`);
    },
    log,
  };
}

/** Null when sending mails is not set up. */
export function createNotifyDeps(): NotifyDeps | null {
  const config = mailConfigOrNull();
  if (!config) return null;
  const db = createAdminClient();
  return {
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    async claim(messageId) {
      const { data, error } = await db.rpc("chat_claim_notifications", { p_message_id: messageId });
      if (error) throw new Error(error.message);
      return data.map((r) => ({ userId: r.user_id, email: r.email }));
    },
    async loadMessage(messageId) {
      const { data: m, error } = await db
        .from("chat_messages")
        .select("id, channel_id, client_id, author_name, author_side, body, file_name")
        .eq("id", messageId)
        .is("deleted_at", null)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!m) return null;
      const { data: client } = await db.from("clients").select("name").eq("id", m.client_id).single();
      return {
        id: m.id,
        channelId: m.channel_id,
        author: m.author_name,
        side: m.author_side,
        clientName: client?.name ?? "Kunde",
        body: m.body,
        fileName: m.file_name,
      };
    },
    async send(to, mail, idempotencyKey) {
      await sendMail({ to: [to], ...mail, idempotencyKey }, config.RESEND_API_KEY, config.MAIL_FROM);
    },
    async release(channelId, userId) {
      await db
        .from("chat_reads")
        .update({ notified_at: null })
        .eq("channel_id", channelId)
        .eq("user_id", userId);
    },
    portalUrl: publicEnv().NEXT_PUBLIC_APP_URL,
    log,
  };
}
