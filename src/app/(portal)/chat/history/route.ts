import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { chatSession, NO_STORE } from "@/lib/chat/http";
import { listMessages } from "@/lib/chat/queries";

const inputSchema = z.object({ channel: z.uuid(), before: z.iso.datetime({ offset: true }) });

/** Older messages of a channel. */
export async function GET(request: NextRequest) {
  const session = await chatSession(request);
  if (session instanceof NextResponse) return session;
  const parsed = inputSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 422, ...NO_STORE });
  return NextResponse.json(
    await listMessages(parsed.data.channel, session.userId, parsed.data.before),
    NO_STORE,
  );
}
