import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { FILE_MAX } from "@/lib/chat/chat";
import { chatSession, NO_STORE } from "@/lib/chat/http";
import { notifyUnread } from "@/lib/chat/notify";
import { sendChatMessage } from "@/lib/chat/send";
import { createNotifyDeps, createSendDeps } from "@/lib/chat/send-deps";
import { DEMO_NOTICE } from "@/lib/demo/mode";

/** Long enough for the mail that waits whether the message is read (lib/chat/notify.ts). */
export const maxDuration = 60;

const inputSchema = z.object({
  id: z.uuid(),
  channelId: z.uuid(),
  body: z.string().max(20_000),
  replyTo: z.uuid().nullable(),
});

/** Sends a message, with a file if there is one. */
export async function POST(request: NextRequest) {
  const session = await chatSession(request);
  if (session instanceof NextResponse) return session;
  if (session.demo) return NextResponse.json({ error: DEMO_NOTICE }, { status: 403, ...NO_STORE });
  if (Number(request.headers.get("content-length") ?? 0) > FILE_MAX + 100_000) {
    return NextResponse.json({ error: "Die Datei ist zu groß. Möglich sind bis zu 4 MB." }, { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  const parsed = inputSchema.safeParse({
    id: form?.get("id"),
    channelId: form?.get("channelId"),
    body: form?.get("body"),
    replyTo: form?.get("replyTo") || null,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Die Nachricht konnte nicht gesendet werden." }, { status: 422 });
  }
  const file = form?.get("file");
  const result = await sendChatMessage(await createSendDeps(), {
    ...parsed.data,
    file: file instanceof File ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) } : null,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status, ...NO_STORE });

  const deps = result.sent ? createNotifyDeps() : null;
  if (deps) after(() => notifyUnread(deps, parsed.data.id));
  return NextResponse.json({ ok: true }, { status: 201, ...NO_STORE });
}
