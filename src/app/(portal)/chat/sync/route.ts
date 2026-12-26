import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { ChatChannel, ChatMessage } from "@/lib/chat/chat";
import { chatSession, NO_STORE } from "@/lib/chat/http";
import { listChannels, listMessages } from "@/lib/chat/queries";
import { updateDemoState } from "@/lib/demo/client";
import { createClient } from "@/lib/supabase/server";

const inputSchema = z.object({
  channelId: z.uuid().nullable(),
  /** Version of the messages on screen; they are only sent again if it changed. */
  version: z.number().int().nullable(),
  /** Marks everything up to this message as read. */
  readUntil: z.iso.datetime({ offset: true }).nullable(),
});

export interface SyncResponse {
  channels: ChatChannel[];
  messages: ChatMessage[] | null;
}

/** What an open chat asks for every few seconds. */
export async function POST(request: NextRequest) {
  const session = await chatSession(request);
  if (session instanceof NextResponse) return session;
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 422, ...NO_STORE });
  const { channelId, version, readUntil } = parsed.data;

  if (channelId && readUntil && session.demo) {
    await updateDemoState((s) => ({ ...s, readChannels: [...new Set([...s.readChannels, channelId])] }));
  } else if (channelId && readUntil) {
    const supabase = await createClient();
    const { error } = await supabase.rpc("chat_mark_read", { p_channel_id: channelId, p_until: readUntil });
    if (error) console.error(JSON.stringify({ event: "chat_mark_read_failed", code: error.code ?? null }));
  }
  // Versions first: a message arriving in between is loaded now and once more next time, never missed.
  const channels = await listChannels();
  const channel = channels.find((c) => c.id === channelId);
  const messages =
    channel && channel.version !== version ? (await listMessages(channel.id, session.userId)).messages : null;
  return NextResponse.json({ channels, messages } satisfies SyncResponse, NO_STORE);
}
