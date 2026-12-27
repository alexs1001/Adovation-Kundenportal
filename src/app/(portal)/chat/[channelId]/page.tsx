import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { pageTitle } from "@/lib/brand";
import { clientHasLogins, listChannels, listMessages } from "@/lib/chat/queries";
import { ChatApp } from "../chat-app";

export const metadata = { title: pageTitle("Chat") };

export default async function ChannelPage({ params }: PageProps<"/chat/[channelId]">) {
  const session = await requireSession();
  const { channelId } = await params;
  const admin = session.profile.role === "admin";
  // RLS: channels of other clients are not in the list.
  const channels = await listChannels();
  const channel = channels.find((c) => c.id === channelId);
  if (!channel) notFound();
  const [page, hasLogins] = await Promise.all([
    listMessages(channel.id, session.userId),
    admin ? clientHasLogins(channel.clientId) : true,
  ]);
  return (
    <ChatApp
      key={channel.id}
      admin={admin}
      me={session.displayName ?? (admin ? "Adovation" : channel.clientName)}
      channels={channels}
      channelId={channel.id}
      messages={page.messages}
      more={page.more}
      noLogin={!hasLogins}
    />
  );
}
