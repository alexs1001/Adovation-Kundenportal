"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { CountBadge } from "@/components/shell/chat-badge";
import { useToast } from "@/components/toast";
import { FormError, ghostButton, inputClass, primaryButton, secondaryButton } from "@/components/ui";
import { CHANNEL_NAME_MAX, type ChatChannel } from "@/lib/chat/chat";
import {
  archiveChannelAction,
  createChannelAction,
  renameChannelAction,
  type ChatActionResult,
} from "./actions";

/** Channels of one client as tabs. The team can add, rename and archive them. */
export function ChannelBar({
  channels,
  current,
  admin,
  onChanged,
}: {
  channels: ChatChannel[];
  current: ChatChannel;
  admin: boolean;
  onChanged: () => void;
}) {
  const [dialog, setDialog] = useState<"new" | "edit" | null>(null);
  const [round, setRound] = useState(0);
  const open = (which: "new" | "edit") => {
    setRound(round + 1);
    setDialog(which);
  };
  // One channel needs no tabs.
  if (!admin && channels.length < 2) return null;

  return (
    <div className="border-line flex items-center gap-1 border-b px-3 py-1.5">
      <nav aria-label="Kanäle" className="min-w-0 flex-1 [scrollbar-width:none] overflow-x-auto">
        <ul className="flex gap-1">
          {channels.map((c) => {
            const active = c.id === current.id;
            return (
              <li key={c.id}>
                <Link
                  href={`/chat/${c.id}`}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-9 items-center gap-1 rounded-lg px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors lg:h-8 ${
                    active ? "bg-press text-ink" : "text-muted hover:bg-hover hover:text-ink"
                  }`}
                >
                  <span aria-hidden className="opacity-60">
                    #
                  </span>
                  {c.name}
                  {c.archived && <span className="font-normal">(archiviert)</span>}
                  {!active && <CountBadge count={c.unread} />}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {admin && (
        <>
          <button type="button" onClick={() => open("new")} className={`${ghostButton} shrink-0 text-[13px]`}>
            <Icon name="plus" className="size-4" /> Kanal
          </button>
          <button
            type="button"
            onClick={() => open("edit")}
            aria-label="Kanal bearbeiten"
            className={`${ghostButton} shrink-0`}
          >
            <Icon name="edit" className="size-4" />
          </button>
          <Modal
            open={dialog !== null}
            onClose={() => setDialog(null)}
            label={dialog === "edit" ? "Kanal bearbeiten" : "Neuer Kanal"}
          >
            {/* Stays while the dialog closes, starts fresh with the next one. */}
            <ChannelForm
              key={round}
              channel={dialog === "new" ? null : current}
              clientId={current.clientId}
              close={() => setDialog(null)}
              onChanged={onChanged}
            />
          </Modal>
        </>
      )}
    </div>
  );
}

function ChannelForm({
  channel: given,
  clientId,
  close,
  onChanged,
}: {
  channel: ChatChannel | null;
  clientId: string;
  close: () => void;
  onChanged: () => void;
}) {
  const [channel] = useState(given);
  const [name, setName] = useState(channel?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const run = (action: () => Promise<ChatActionResult>, done: string) =>
    start(async () => {
      const result = await action().catch(
        () => ({ ok: false, error: "Keine Verbindung. Bitte erneut versuchen." }) as const,
      );
      if (!result.ok) return setError(result.error);
      close();
      toast({ text: done });
      if (result.id) router.push(`/chat/${result.id}`);
      else onChanged();
    });

  return (
    <form
      className="space-y-4 p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (channel) run(() => renameChannelAction(channel.id, name), "Name geändert");
        else run(() => createChannelAction(clientId, name), "Kanal angelegt");
      }}
    >
      <div>
        <h2 className="text-lg leading-7 font-semibold tracking-[-0.015em]">
          {channel ? "Kanal bearbeiten" : "Neuer Kanal"}
        </h2>
        <p className="text-muted mt-0.5 text-sm leading-6">
          {channel
            ? "Der Kunde sieht den neuen Namen sofort."
            : "Für ein eigenes Thema, z. B. „Landingpage“ oder „Rechnungen“. Der Kunde sieht den Kanal sofort."}
        </p>
      </div>
      <label className="block space-y-1.5 text-sm font-medium">
        <span>Name</span>
        <input
          autoFocus
          value={name}
          maxLength={CHANNEL_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={error ? true : undefined}
          className={`${inputClass} font-normal`}
        />
      </label>
      {error && <FormError>{error}</FormError>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending} className={primaryButton}>
          {channel ? "Speichern" : "Kanal anlegen"}
        </button>
        <button type="button" onClick={close} className={secondaryButton}>
          Abbrechen
        </button>
        {channel && !channel.isDefault && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              run(
                () => archiveChannelAction(channel.id, !channel.archived),
                channel.archived ? "Kanal wieder geöffnet" : "Kanal archiviert",
              )
            }
            className={`${ghostButton} ml-auto`}
          >
            {channel.archived ? "Wieder öffnen" : "Archivieren"}
          </button>
        )}
      </div>
      {channel && !channel.isDefault && !channel.archived && (
        <p className="text-muted text-[13px] leading-5">
          Archivierte Kanäle bleiben für beide Seiten lesbar, neue Nachrichten sind dort nicht mehr möglich.
        </p>
      )}
    </form>
  );
}
