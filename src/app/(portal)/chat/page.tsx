import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { pageTitle } from "@/lib/brand";
import { sortChannels } from "@/lib/chat/chat";
import { listChannels } from "@/lib/chat/queries";
import { ChatApp } from "./chat-app";

export const metadata = { title: pageTitle("Chat") };

/** Clients go straight to their chat; the team sees one chat per client. */
export default async function ChatPage() {
  const session = await requireSession();
  const channels = await listChannels();
  if (session.profile.role !== "admin") {
    const first = sortChannels(channels)[0];
    redirect(first ? `/chat/${first.id}` : "/dashboard");
  }
  return <ChatApp admin channels={channels} channelId={null} messages={[]} more={false} noLogin={false} />;
}
