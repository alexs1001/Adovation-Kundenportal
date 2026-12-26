import "server-only";
import type { Tables } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { CHAT_EMOJIS, PAGE_SIZE, previewText, type ChatChannel, type ChatMessage } from "./chat";

/** All reads act as the logged-in user, RLS decides what is visible. */

export async function listChannels(): Promise<ChatChannel[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("chat_overview");
  if (error) throw error;
  return data.map((c) => ({
    id: c.channel_id,
    clientId: c.client_id,
    clientName: c.client_name,
    name: c.name,
    isDefault: c.is_default,
    archived: c.archived,
    version: c.version,
    last: c.last_at
      ? {
          at: c.last_at,
          author: c.last_author ?? "",
          text: previewText({ body: c.last_body ?? "", fileName: c.last_file }),
        }
      : null,
    unread: c.unread,
    ownReadAt: c.own_read_at,
    otherReadAt: c.other_read_at,
  }));
}

const COLUMNS =
  "id, author_id, author_name, author_side, body, reply_to, file_name, file_type, file_size, created_at, edited_at, deleted_at, chat_reactions(user_id, emoji)" as const;

/** One page of a channel, oldest first: the newest messages, or those before a point in time. */
export async function listMessages(
  channelId: string,
  userId: string,
  before: string | null = null,
): Promise<{ messages: ChatMessage[]; more: boolean }> {
  const supabase = await createClient();
  let query = supabase
    .from("chat_messages")
    .select(COLUMNS)
    .eq("channel_id", channelId)
    .order("created_at", { ascending: false })
    .limit(PAGE_SIZE + 1);
  if (before) query = query.lt("created_at", before);
  const { data, error } = await query;
  if (error) throw error;
  const rows = data.slice(0, PAGE_SIZE).reverse();

  type Quoted = Pick<Tables<"chat_messages">, "id" | "author_name" | "body" | "file_name" | "deleted_at">;
  const quoted = new Map<string, Quoted>(rows.map((r) => [r.id, r]));
  const missing = rows.flatMap((r) => (r.reply_to && !quoted.has(r.reply_to) ? [r.reply_to] : []));
  if (missing.length > 0) {
    const older = await supabase
      .from("chat_messages")
      .select("id, author_name, body, file_name, deleted_at")
      .in("id", missing);
    if (older.error) throw older.error;
    for (const m of older.data) quoted.set(m.id, m);
  }

  const messages = rows.map((r): ChatMessage => {
    const reply = r.reply_to ? quoted.get(r.reply_to) : undefined;
    const reactions = new Map<string, { emoji: string; count: number; own: boolean }>();
    for (const { emoji, user_id } of r.chat_reactions) {
      const entry = reactions.get(emoji) ?? { emoji, count: 0, own: false };
      entry.count++;
      entry.own ||= user_id === userId;
      reactions.set(emoji, entry);
    }
    return {
      id: r.id,
      author: r.author_name,
      side: r.author_side,
      own: r.author_id === userId,
      body: r.body,
      createdAt: r.created_at,
      edited: r.edited_at !== null,
      deleted: r.deleted_at !== null,
      replyTo: reply
        ? {
            id: reply.id,
            author: reply.author_name,
            text: previewText({ body: reply.body, fileName: reply.file_name, deleted: !!reply.deleted_at }),
          }
        : null,
      file:
        r.file_name && r.file_type && r.file_size
          ? { name: r.file_name, type: r.file_type, size: r.file_size }
          : null,
      reactions: CHAT_EMOJIS.flatMap((e) => reactions.get(e) ?? []),
    };
  });
  return { messages, more: data.length > PAGE_SIZE };
}

/** Whether anyone at the client can log in at all. Admins only (RLS on profiles). */
export async function clientHasLogins(clientId: string): Promise<boolean> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("client_id", clientId)
    .eq("role", "client");
  if (error) throw error;
  return (count ?? 0) > 0;
}
