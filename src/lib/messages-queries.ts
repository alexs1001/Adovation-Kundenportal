import "server-only";
import type { Session } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { MessageView } from "./messages";

const COLUMNS = "id, title, body, link_label, link_url, created_at" as const;

const toView = (m: {
  id: string;
  title: string;
  body: string;
  link_label: string | null;
  link_url: string | null;
  created_at: string;
}): MessageView => ({
  id: m.id,
  title: m.title,
  body: m.body,
  linkLabel: m.link_label,
  linkUrl: m.link_url,
  createdAt: m.created_at,
});

/** Messages to the user's company, newest first. RLS leaves out others and withdrawn ones. */
export async function listMyMessages(session: Session): Promise<(MessageView & { read: boolean })[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .select(`${COLUMNS}, message_reads(user_id)`)
    .eq("message_reads.user_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data.map((m) => ({ ...toView(m), read: m.message_reads.length > 0 }));
}

/** What opens by itself, oldest first. Messages from before the login existed do not. */
export async function listUnreadMessages(session: Session): Promise<MessageView[]> {
  const since = Date.parse(session.profile.created_at);
  return (await listMyMessages(session)).filter((m) => !m.read && Date.parse(m.createdAt) >= since).reverse();
}

export interface SentMessage extends MessageView {
  withdrawnAt: string | null;
  recipients: {
    id: string;
    name: string;
    /** Logins of the client that have confirmed the message. */
    readers: { name: string | null; at: string }[];
    logins: number;
  }[];
}

/** Everything Adovation has sent, with who has read it. Admins only (RLS). */
export async function listSentMessages(): Promise<SentMessage[]> {
  const supabase = await createClient();
  const [messages, logins] = await Promise.all([
    supabase
      .from("messages")
      .select(
        `${COLUMNS}, withdrawn_at, message_recipients(clients(id, name)), message_reads(read_at, profiles(client_id, full_name))`,
      )
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("profiles").select("client_id").eq("role", "client"),
  ]);
  if (messages.error) throw messages.error;
  if (logins.error) throw logins.error;
  return messages.data.map((m) => ({
    ...toView(m),
    withdrawnAt: m.withdrawn_at,
    recipients: m.message_recipients
      .flatMap((r) => r.clients ?? [])
      .map((c) => ({
        id: c.id,
        name: c.name,
        readers: m.message_reads
          .filter((r) => r.profiles?.client_id === c.id)
          .map((r) => ({ name: r.profiles?.full_name ?? null, at: r.read_at })),
        logins: logins.data.filter((p) => p.client_id === c.id).length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "de")),
  }));
}
