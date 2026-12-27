"use client";

import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Popover } from "@/components/popover";
import { Avatar } from "@/components/ui";
import {
  CHAT_EMOJIS,
  formatClock,
  formatFileSize,
  isImage,
  linkParts,
  type ChatMessage,
} from "@/lib/chat/chat";

export interface MessageActions {
  reply(message: ChatMessage): void;
  edit(message: ChatMessage): void;
  remove(message: ChatMessage): void;
  react(message: ChatMessage, emoji: string): void;
}

/** Text with working links, line breaks as typed. */
function Body({ text }: { text: string }) {
  return (
    <p className="text-[15px] leading-6 break-words whitespace-pre-wrap">
      {linkParts(text).map((part, i) =>
        part.href ? (
          <a
            key={i}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer"
            className="decoration-line-strong underline underline-offset-4 transition-colors hover:decoration-current"
          >
            {part.text}
          </a>
        ) : (
          part.text
        ),
      )}
    </p>
  );
}

function Attachment({ message }: { message: ChatMessage }) {
  const file = message.file!;
  const href = `/chat/files/${message.id}`;
  if (isImage(file.type)) {
    return (
      <a href={href} target="_blank" rel="noopener" className="mt-1 block w-fit">
        {/* Private and already small, so no image optimizer. White behind it in both themes: logos are often transparent. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={href}
          alt={file.name}
          loading="lazy"
          className="border-line max-h-72 min-h-16 max-w-full min-w-16 rounded-xl border bg-[#fff] object-contain sm:max-w-sm"
        />
      </a>
    );
  }
  return (
    <a
      href={href}
      download={file.name}
      className="border-line bg-surface hover:bg-subtle mt-1 flex w-fit max-w-full items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors"
    >
      <Icon name="file" className="text-muted" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{file.name}</span>
        <span className="text-muted block text-xs">{formatFileSize(file.size)}</span>
      </span>
      <Icon name="download" className="text-muted size-4" />
    </a>
  );
}

function MenuRow({
  icon,
  onClick,
  bad = false,
  children,
}: {
  icon: IconName;
  onClick: () => void;
  bad?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`hover:bg-hover active:bg-press flex min-h-11 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm font-medium transition-colors sm:min-h-9 ${bad ? "text-bad" : ""}`}
    >
      <Icon name={icon} className="size-[18px]" /> {children}
    </button>
  );
}

function Menu({
  message,
  actions,
  canDelete,
}: {
  message: ChatMessage;
  actions: MessageActions;
  canDelete: boolean;
}) {
  return (
    <Popover
      label={`Nachricht von ${message.author}`}
      align="end"
      className="sm:w-60"
      triggerClass="text-muted hover:bg-press hover:text-ink flex size-8 items-center justify-center rounded-lg transition-[color,background-color,opacity] [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[open=true]:opacity-100"
      trigger={
        <>
          <Icon name="dots" className="size-[18px]" />
          <span className="sr-only">Antworten und mehr</span>
        </>
      }
    >
      {(close) => {
        const run = (action: () => void) => () => {
          close();
          action();
        };
        return (
          <div className="p-1.5 max-sm:p-3">
            <div className="flex justify-between pb-1">
              {CHAT_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={run(() => actions.react(message, emoji))}
                  aria-label={`Mit ${emoji} reagieren`}
                  className="hover:bg-hover active:bg-press flex size-11 items-center justify-center rounded-lg text-xl transition-transform active:scale-90 sm:size-9 sm:text-lg"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <MenuRow icon="reply" onClick={run(() => actions.reply(message))}>
              Antworten
            </MenuRow>
            {message.own && (
              <MenuRow icon="edit" onClick={run(() => actions.edit(message))}>
                Bearbeiten
              </MenuRow>
            )}
            {canDelete && (
              <MenuRow icon="trash" bad onClick={run(() => actions.remove(message))}>
                Löschen
              </MenuRow>
            )}
          </div>
        );
      }}
    </Popover>
  );
}

/** One message. Several in a row by the same person share the name above them. */
export function MessageRow({
  message,
  continued,
  actions,
  canDelete = false,
  footer,
  dimmed = false,
}: {
  message: ChatMessage;
  continued: boolean;
  /** Without actions the message can only be read. */
  actions: MessageActions | null;
  canDelete?: boolean;
  footer?: ReactNode;
  dimmed?: boolean;
}) {
  const { replyTo } = message;
  return (
    <li
      id={`message-${message.id}`}
      className={`group hover:bg-hover relative flex gap-3 px-4 py-0.5 transition-colors sm:px-5 ${continued ? "" : "mt-3"} ${dimmed ? "opacity-60" : ""}`}
    >
      {continued ? (
        <span className="text-muted w-9 shrink-0 pt-1 text-center text-[11px] leading-4 tabular-nums opacity-0 group-hover:opacity-100">
          {formatClock(message.createdAt)}
        </span>
      ) : (
        <Avatar name={message.author} className="mt-0.5 size-9" />
      )}
      <div className="min-w-0 flex-1">
        {!continued && (
          <p className="flex flex-wrap items-baseline gap-x-2 pr-8">
            <span className="text-sm font-semibold">{message.author}</span>
            {message.side === "team" && message.author !== "Adovation" && (
              <span className="bg-subtle text-muted self-center rounded-md px-1.5 py-0.5 text-[11px] leading-none font-medium">
                Adovation
              </span>
            )}
            <time dateTime={message.createdAt} className="text-muted text-xs tabular-nums">
              {formatClock(message.createdAt)}
            </time>
          </p>
        )}
        {message.deleted ? (
          <p className="text-muted text-sm leading-6 italic">Nachricht gelöscht</p>
        ) : (
          <>
            {replyTo && (
              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById(`message-${replyTo.id}`)
                    ?.scrollIntoView({ block: "center", behavior: "smooth" })
                }
                className="border-line-strong text-muted hover:text-ink my-1 block max-w-full truncate border-l-2 pl-2.5 text-left text-[13px] leading-5 transition-colors"
              >
                <span className="font-medium">{replyTo.author}</span> {replyTo.text}
              </button>
            )}
            {message.body && <Body text={message.body} />}
            {message.file && <Attachment message={message} />}
            {message.edited && <p className="text-muted text-xs">bearbeitet</p>}
            {message.reactions.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1 pb-0.5">
                {message.reactions.map((r) => (
                  <button
                    key={r.emoji}
                    type="button"
                    disabled={!actions}
                    onClick={() => actions?.react(message, r.emoji)}
                    aria-pressed={r.own}
                    className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[13px] tabular-nums transition-colors ${
                      r.own ? "border-line-strong bg-press" : "border-line bg-surface hover:bg-subtle"
                    }`}
                  >
                    {r.emoji} {r.count}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {footer}
      </div>
      {actions && !message.deleted && (
        <div className="absolute top-0 right-2 sm:right-3">
          <Menu message={message} actions={actions} canDelete={canDelete} />
        </div>
      )}
    </li>
  );
}
