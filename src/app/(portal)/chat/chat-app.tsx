"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Crumb } from "@/components/crumbs";
import { Icon } from "@/components/icons";
import { CountBadge, setUnreadChats } from "@/components/shell/chat-badge";
import { Modal } from "@/components/modal";
import { useToast } from "@/components/toast";
import {
  Avatar,
  EmptyState,
  Notice,
  h1Class,
  dangerButton,
  secondaryButton,
  textLink,
} from "@/components/ui";
import {
  FILE_MAX,
  formatDay,
  groupByClient,
  layoutMessages,
  mergeMessages,
  sortChannels,
  syncDelay,
  totalUnread,
  type ChatChannel,
  type ChatMessage,
} from "@/lib/chat/chat";
import { deleteMessageAction, editMessageAction, reactAction, type ChatActionResult } from "./actions";
import { ChannelBar } from "./channel-bar";
import { ChatList } from "./chat-list";
import { Composer } from "./composer";
import { MessageRow, type MessageActions } from "./message-row";
import { prepareImage } from "./prepare-image";
import type { SyncResponse } from "./sync/route";

/** Own message on its way, or stuck. */
interface Outgoing {
  message: ChatMessage;
  file: File | null;
  error: string | null;
}

const OFFLINE = "Keine Verbindung. Bitte erneut versuchen.";
/** Closer than this to the end counts as reading the newest messages. */
const NEAR_END = 80;

/** Phones: the chat ends where the keyboard begins. */
function useKeyboardHeight() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const fit = () => {
      if (viewport.scale !== 1) return; // zoomed in, not a keyboard
      root.style.setProperty("--chat-height", `${viewport.height}px`);
      if (viewport.offsetTop > 0) window.scrollTo(0, 0);
    };
    fit();
    viewport.addEventListener("resize", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      root.style.removeProperty("--chat-height");
    };
  }, []);
}

export function ChatApp({
  admin,
  me = "",
  channels: initialChannels,
  channelId,
  messages: initialMessages,
  more: initialMore,
  noLogin,
}: {
  admin: boolean;
  /** Name shown next to own messages until the server has them. */
  me?: string;
  channels: ChatChannel[];
  /** Null: only the list of chats. */
  channelId: string | null;
  messages: ChatMessage[];
  more: boolean;
  /** Nobody at this client can log in yet. */
  noLogin: boolean;
}) {
  const toast = useToast();
  useKeyboardHeight();
  const [channels, setChannels] = useState(initialChannels);
  const [messages, setMessages] = useState(initialMessages);
  const [more, setMore] = useState(initialMore);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const [connection, setConnection] = useState<"ok" | "lost" | "signed-out">("ok");
  const [nearEnd, setNearEnd] = useState(true);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);

  const [deleting, setDeleting] = useState<ChatMessage | null>(null);

  const channel = channels.find((c) => c.id === channelId) ?? null;
  // Where "Neu" stands; stays while the chat is open, although the messages are read by then.
  const [unreadSince] = useState(() => (channel && channel.unread > 0 ? channel.ownReadAt : null));
  const clients = useMemo(() => (admin ? groupByClient(channels) : []), [admin, channels]);

  const scroller = useRef<HTMLDivElement>(null);
  const version = useRef(channel?.version ?? null);
  const newest = useRef(initialMessages.at(-1)?.createdAt ?? null);
  const readUntil = useRef<string | null>(null);
  const activity = useRef(0);
  const syncing = useRef(false);
  const syncAgain = useRef(false);
  const failures = useRef(0);

  /** Asks for news and says how far the user has read. One request at a time. */
  const sync = useCallback(async () => {
    if (syncing.current) {
      syncAgain.current = true;
      return;
    }
    syncing.current = true;
    try {
      do {
        syncAgain.current = false;
        // Newest messages are at scroll position 0, see the reversed list below.
        const reading =
          document.visibilityState === "visible" && (scroller.current?.scrollTop ?? 0) > -NEAR_END;
        const mark = reading && newest.current !== readUntil.current ? newest.current : null;
        const res = await fetch("/chat/sync", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ channelId, version: version.current, readUntil: mark }),
        });
        if (res.redirected || res.status === 401) {
          setConnection("signed-out");
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        const news = (await res.json()) as SyncResponse;
        if (mark) readUntil.current = mark;
        failures.current = 0;
        setConnection("ok");
        setChannels(news.channels);
        setUnreadChats(totalUnread(news.channels));
        if (news.messages) {
          const latest = news.messages;
          version.current = news.channels.find((c) => c.id === channelId)?.version ?? null;
          setMessages((current) => mergeMessages(current, latest));
          const last = latest.at(-1)?.createdAt ?? null;
          if (last !== newest.current) {
            newest.current = last;
            activity.current = Date.now();
            syncAgain.current = true; // marks them as read
          }
        }
      } while (syncAgain.current);
    } catch {
      if (++failures.current >= 2) setConnection("lost");
    } finally {
      syncing.current = false;
    }
  }, [channelId]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    activity.current = Date.now();
    const tick = async () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") await sync();
      if (stopped) return;
      clearTimeout(timer);
      timer = setTimeout(tick, syncDelay(Date.now() - activity.current));
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void tick();
    };
    void tick();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [sync]);

  // Messages leave one after the other, so they arrive in the order they were written.
  const queue = useRef(Promise.resolve());
  const deliver = (item: Outgoing) => {
    const { message } = item;
    queue.current = queue.current.then(async () => {
      let error: string | null = OFFLINE;
      try {
        const form = new FormData();
        form.set("id", message.id);
        form.set("channelId", channelId!);
        form.set("body", message.body);
        form.set("replyTo", message.replyTo?.id ?? "");
        if (item.file) form.set("file", item.file);
        const res = await fetch("/chat/send", { method: "POST", body: form });
        if (res.redirected || res.status === 401) setConnection("signed-out");
        else if (res.ok) error = null;
        else error = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? OFFLINE;
      } catch {
        // stays OFFLINE
      }
      if (error) {
        setOutgoing((all) => all.map((o) => (o.message.id === message.id ? { ...o, error } : o)));
      } else {
        activity.current = Date.now();
        await sync();
      }
    });
  };

  const toEnd = () => scroller.current?.scrollTo({ top: 0 });

  const submit = async () => {
    if (editing) {
      const { id, text } = editing;
      setEditing(null);
      await run(() => editMessageAction(id, text));
      return;
    }
    const body = draft.trim();
    const chosen = file;
    const quoted = replyTo;
    setDraft("");
    setFile(null);
    setReplyTo(null);
    const attached = chosen && (await prepareImage(chosen));
    if (attached && attached.size > FILE_MAX) {
      setDraft(body);
      toast({ text: "Die Datei ist zu groß. Möglich sind bis zu 4 MB.", error: true });
      return;
    }
    const item: Outgoing = {
      file: attached,
      error: null,
      message: {
        id: crypto.randomUUID(),
        author: me,
        side: admin ? "team" : "client",
        own: true,
        body,
        createdAt: new Date().toISOString(),
        edited: false,
        deleted: false,
        replyTo: quoted && { id: quoted.id, author: quoted.author, text: quoted.body.slice(0, 120) },
        file: null,
        reactions: [],
      },
    };
    setOutgoing((all) => [...all, item]);
    toEnd();
    deliver(item);
  };

  const run = async (action: () => Promise<ChatActionResult>) => {
    const result = await action().catch(() => ({ ok: false, error: OFFLINE }) as const);
    if (!result.ok) toast({ text: result.error, error: true });
    await sync();
  };

  const actions: MessageActions = {
    reply: (m) => {
      setEditing(null);
      setReplyTo(m);
    },
    edit: (m) => {
      setReplyTo(null);
      setEditing({ id: m.id, text: m.body });
    },
    remove: setDeleting,
    react: (m, emoji) => void run(() => reactAction(m.id, emoji)),
  };

  const loadOlder = async () => {
    setLoadingOlder(true);
    try {
      const query = new URLSearchParams({ channel: channelId!, before: messages[0]!.createdAt });
      const res = await fetch(`/chat/history?${query}`);
      if (!res.ok || res.redirected) throw new Error(String(res.status));
      const older = (await res.json()) as { messages: ChatMessage[]; more: boolean };
      setMessages((current) => [...older.messages, ...current]);
      setMore(older.more);
    } catch {
      toast({ text: OFFLINE, error: true });
    }
    setLoadingOlder(false);
  };

  const list = admin && (
    <aside
      aria-label="Alle Chats"
      className={`border-line min-h-0 flex-col lg:flex lg:w-72 lg:shrink-0 lg:overflow-y-auto lg:border-r ${
        channel ? "hidden" : "flex w-full pb-28 lg:pb-0"
      }`}
    >
      {channel ? (
        <p className="px-4.5 pt-4 pb-2 text-[15px] leading-6 font-semibold">Chat</p>
      ) : (
        <h1 className={`${h1Class} px-4.5 pt-4 pb-2 lg:text-[15px] lg:leading-6 lg:tracking-normal`}>Chat</h1>
      )}
      {clients.length > 0 ? (
        <ChatList clients={clients} activeId={channel?.clientId ?? null} />
      ) : (
        <EmptyState title="Noch keine Kunden" icon="chat" framed={false}>
          Sobald Sie einen Kunden anlegen, gibt es hier seinen Chat.
        </EmptyState>
      )}
    </aside>
  );

  if (!channel) {
    return (
      <div className="flex lg:h-[calc(100dvh-4rem-1px)]">
        {list}
        <div className="hidden flex-1 items-center justify-center lg:flex">
          <EmptyState title="Kein Chat geöffnet" icon="chat" framed={false}>
            Wählen Sie links einen Kunden aus. Jeder Kunde sieht nur seinen eigenen Chat.
          </EmptyState>
        </div>
      </div>
    );
  }

  const title = admin ? channel.clientName : "Adovation-Team";
  const known = new Set(messages.map((m) => m.id));
  const waiting = outgoing.filter((o) => !known.has(o.message.id));
  const rows = layoutMessages(messages, unreadSince);
  const lastOwn = messages.findLast((m) => m.own && !m.deleted);
  const now = new Date();

  return (
    <div className="flex h-[calc(var(--chat-height,100dvh)-3.5rem-env(safe-area-inset-top))] lg:h-[calc(100dvh-4rem-1px)]">
      {admin && <Crumb parent={{ href: "/chat", label: "Chat" }} label={title} />}
      {list}
      <section
        aria-label={`Chat mit ${title}`}
        className="flex min-w-0 flex-1 flex-col"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const dropped = e.dataTransfer.files[0];
          if (dropped && !channel.archived) setFile(dropped);
        }}
      >
        <header className="border-line flex items-center gap-3 border-b px-3 py-2.5 sm:px-4">
          <Link
            href={admin ? "/chat" : "/dashboard"}
            aria-label={admin ? "Alle Chats" : "Zum Dashboard"}
            className="text-muted active:bg-press -mr-1 -ml-1 flex size-10 items-center justify-center rounded-lg lg:hidden"
          >
            <Icon name="back" />
          </Link>
          <Avatar name={title} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15px] leading-5 font-semibold tracking-[-0.01em]">{title}</h1>
            <p className="text-muted truncate text-[13px] leading-5">
              {admin ? `# ${channel.name}` : "Schreiben Sie uns einfach, auch mit Fotos."}
            </p>
          </div>
          {admin && (
            <Link
              href={`/admin/clients/${channel.clientId}`}
              className={`${secondaryButton} hidden shrink-0 sm:inline-flex`}
            >
              Zum Kunden
            </Link>
          )}
        </header>
        <ChannelBar
          channels={sortChannels(channels.filter((c) => c.clientId === channel.clientId))}
          current={channel}
          admin={admin}
          onChanged={() => void sync()}
        />

        <div className="relative min-h-0 flex-1">
          {/* Reversed: the browser itself keeps the newest message in view, also while pictures load. */}
          <div
            ref={scroller}
            onScroll={(e) => {
              const near = e.currentTarget.scrollTop > -NEAR_END;
              if (near !== nearEnd) {
                setNearEnd(near);
                if (near) void sync();
              }
            }}
            className="flex h-full flex-col-reverse overflow-y-auto overscroll-contain"
          >
            <div className="mt-auto pt-3 pb-3">
              {noLogin && (
                <div className="px-4 pb-2 sm:px-5">
                  <Notice tone="warn">
                    Dieser Kunde hat noch keinen Zugang und kann den Chat noch nicht sehen.{" "}
                    <Link href={`/admin/clients/${channel.clientId}`} className={textLink}>
                      Zugang einladen
                    </Link>
                  </Notice>
                </div>
              )}
              {more && (
                <p className="py-2 text-center">
                  <button
                    type="button"
                    disabled={loadingOlder}
                    onClick={loadOlder}
                    className={secondaryButton}
                  >
                    {loadingOlder ? "Wird geladen …" : "Ältere Nachrichten"}
                  </button>
                </p>
              )}
              {messages.length === 0 && waiting.length === 0 && (
                <EmptyState title="Noch keine Nachrichten" icon="chat" framed={false}>
                  {admin
                    ? "Schreiben Sie die erste Nachricht. Der Kunde bekommt eine E-Mail, wenn er sie nicht gleich liest."
                    : "Hier erreichen Sie Ihr Adovation-Team direkt. Sobald wir antworten, bekommen Sie eine E-Mail."}
                </EmptyState>
              )}
              <ol role="log" aria-label="Nachrichten">
                {rows.map(({ message, newDay, firstNew, continued }) => (
                  <Fragment key={message.id}>
                    {newDay && (
                      <li className="text-muted flex items-center gap-3 px-4 pt-5 pb-1 text-xs font-medium sm:px-5">
                        <span aria-hidden className="bg-line h-px flex-1" />
                        <span suppressHydrationWarning>{formatDay(message.createdAt, now)}</span>
                        <span aria-hidden className="bg-line h-px flex-1" />
                      </li>
                    )}
                    {firstNew && (
                      <li className="text-accent-text flex items-center gap-3 px-4 pt-3 text-xs font-medium sm:px-5">
                        <span aria-hidden className="bg-accent h-px flex-1 opacity-40" />
                        Neu
                      </li>
                    )}
                    <MessageRow
                      message={message}
                      continued={continued}
                      actions={channel.archived ? null : actions}
                      canDelete={message.own || admin}
                      footer={
                        message === lastOwn &&
                        channel.otherReadAt !== null &&
                        channel.otherReadAt >= message.createdAt && (
                          <p className="text-muted text-xs leading-5">Gelesen</p>
                        )
                      }
                    />
                  </Fragment>
                ))}
                {waiting.map((item, i) => (
                  <MessageRow
                    key={item.message.id}
                    message={item.message}
                    continued={i > 0 || messages.at(-1)?.own === true}
                    actions={null}
                    dimmed={!item.error}
                    footer={
                      item.error ? (
                        <p role="alert" className="text-bad flex flex-wrap items-center gap-x-3 text-[13px]">
                          <span>{item.error}</span>
                          <button
                            type="button"
                            className={`${textLink} py-1`}
                            onClick={() => {
                              const again = { ...item, error: null };
                              setOutgoing((all) =>
                                all.map((o) => (o.message.id === item.message.id ? again : o)),
                              );
                              deliver(again);
                            }}
                          >
                            Erneut senden
                          </button>
                          <button
                            type="button"
                            className={`${textLink} py-1`}
                            onClick={() =>
                              setOutgoing((all) => all.filter((o) => o.message.id !== item.message.id))
                            }
                          >
                            Verwerfen
                          </button>
                        </p>
                      ) : (
                        <p className="text-muted text-xs leading-5">
                          {item.file ? `${item.file.name} wird gesendet …` : "Wird gesendet …"}
                        </p>
                      )
                    }
                  />
                ))}
              </ol>
            </div>
          </div>
          {!nearEnd && (
            <button
              type="button"
              onClick={() => scroller.current?.scrollTo({ top: 0, behavior: "smooth" })}
              className="bg-surface shadow-pop animate-rise absolute inset-x-0 bottom-2 mx-auto flex h-9 w-fit items-center gap-2 rounded-full px-3.5 text-[13px] font-medium"
            >
              {channel.unread > 0 ? "Neue Nachrichten" : "Zum Ende"}
              <CountBadge count={channel.unread} />
              <Icon name="down" className="size-4" />
            </button>
          )}
        </div>

        {connection !== "ok" && (
          <p role="status" className="bg-warn-soft text-warn px-4 py-1.5 text-[13px]">
            {connection === "lost" ? (
              "Keine Verbindung. Neue Nachrichten erscheinen, sobald Sie wieder online sind."
            ) : (
              <>
                Sie sind nicht mehr angemeldet.{" "}
                <a href={`/login?next=/chat/${channel.id}`} className={textLink}>
                  Neu anmelden
                </a>
              </>
            )}
          </p>
        )}
        {channel.archived ? (
          <p className="text-muted border-line border-t px-4 py-4 text-center text-sm">
            Dieser Kanal ist archiviert. Sie können ihn weiter lesen.
          </p>
        ) : (
          <Composer
            text={editing ? editing.text : draft}
            onText={(text) => (editing ? setEditing({ ...editing, text }) : setDraft(text))}
            file={file}
            onFile={setFile}
            replyTo={replyTo}
            editing={editing !== null}
            onCancel={() => {
              setEditing(null);
              setReplyTo(null);
            }}
            onSubmit={() => void submit()}
            placeholder={admin ? `Nachricht an ${channel.clientName}` : "Nachricht schreiben"}
          />
        )}
      </section>
      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        label="Nachricht löschen"
        className="sm:max-w-sm"
      >
        <div className="p-5 sm:p-6">
          <h2 className="text-lg leading-7 font-semibold tracking-[-0.015em]">Nachricht löschen?</h2>
          <p className="text-muted mt-1 text-sm leading-6">
            Text und Datei verschwinden für beide Seiten und lassen sich nicht wiederherstellen.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              className={dangerButton}
              onClick={() => {
                const { id } = deleting!;
                setDeleting(null);
                void run(() => deleteMessageAction(id));
              }}
            >
              Löschen
            </button>
            <button type="button" onClick={() => setDeleting(null)} className={secondaryButton}>
              Abbrechen
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
