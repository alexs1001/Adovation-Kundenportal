import Link from "next/link";
import { CountBadge } from "@/components/shell/chat-badge";
import { Avatar } from "@/components/ui";
import { formatShort, type ChatClient } from "@/lib/chat/chat";

/** Channel to open for a client: an unread one, else the one last written in. */
function entryChannel({ channels }: ChatClient): string {
  const newest = [...channels].sort((a, b) => ((a.last?.at ?? "") < (b.last?.at ?? "") ? 1 : -1))[0]!;
  return (channels.find((c) => c.unread > 0) ?? (newest.last ? newest : channels[0]!)).id;
}

/** All clients with their latest message, for the team. */
export function ChatList({ clients, activeId }: { clients: ChatClient[]; activeId: string | null }) {
  const now = new Date();
  return (
    <ul className="space-y-0.5 px-2 pb-2">
      {clients.map((client) => {
        const active = client.id === activeId;
        return (
          <li key={client.id}>
            <Link
              href={`/chat/${entryChannel(client)}`}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-2.5 py-2.5 transition-colors ${
                active ? "bg-press" : "hover:bg-hover active:bg-press"
              }`}
            >
              <Avatar name={client.name} className="size-10 lg:size-9" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium">{client.name}</span>
                  {client.last && (
                    <span className="text-muted shrink-0 text-xs tabular-nums" suppressHydrationWarning>
                      {formatShort(client.last.at, now)}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2">
                  <span
                    className={`truncate text-[13px] leading-5 ${client.unread > 0 ? "text-ink" : "text-muted"}`}
                  >
                    {client.last ? `${client.last.author}: ${client.last.text}` : "Noch keine Nachrichten"}
                  </span>
                  <CountBadge count={client.unread} />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
