import { NextResponse, type NextRequest } from "next/server";
import { totalUnread } from "@/lib/chat/chat";
import { chatSession, NO_STORE } from "@/lib/chat/http";
import { listChannels } from "@/lib/chat/queries";

/** Number for the menu. */
export async function GET(request: NextRequest) {
  const session = await chatSession(request);
  if (session instanceof NextResponse) return session;
  return NextResponse.json({ unread: totalUnread(await listChannels()) }, NO_STORE);
}
