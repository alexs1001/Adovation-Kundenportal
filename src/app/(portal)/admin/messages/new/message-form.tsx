"use client";

import { useState, useTransition } from "react";
import { MessageDialogContent, messageDialogClass } from "@/components/message-dialog";
import { Modal } from "@/components/modal";
import { Card, FormError, inputClass, primaryButton, secondaryButton } from "@/components/ui";
import { linkAddress, messageSchema, type MessageView } from "@/lib/messages";
import { sendMessageAction, type MessageInput, type SendState } from "../actions";

const EMPTY: MessageInput = {
  title: "",
  body: "",
  linkLabel: "",
  linkUrl: "",
  audience: "all",
  clientIds: [],
};

/** Write, look at it the way clients will, then send. */
export function MessageForm({ clients }: { clients: { id: string; name: string; active: boolean }[] }) {
  const [input, setInput] = useState(EMPTY);
  const [state, setState] = useState<SendState>({});
  const [preview, setPreview] = useState<MessageView | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const errors = state.fieldErrors ?? {};
  const active = clients.filter((c) => c.active);

  const set = (patch: Partial<MessageInput>) => setInput((i) => ({ ...i, ...patch }));
  const toggle = (id: string, on: boolean) =>
    set({ clientIds: on ? [...input.clientIds, id] : input.clientIds.filter((c) => c !== id) });

  const recipients =
    input.audience === "all"
      ? `alle aktiven Kunden (${active.length})`
      : clients
          .filter((c) => input.clientIds.includes(c.id))
          .map((c) => c.name)
          .join(", ");

  function showPreview() {
    const parsed = messageSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: SendState["fieldErrors"] = {};
      for (const issue of parsed.error.issues) {
        fieldErrors[issue.path[0] as keyof MessageInput] ??= issue.message;
      }
      setState({ fieldErrors });
      return;
    }
    const m = parsed.data;
    setState({});
    setPreview({
      id: "preview",
      title: m.title,
      body: m.body,
      linkLabel: m.linkLabel || null,
      linkUrl: linkAddress(m.linkUrl),
      createdAt: new Date().toISOString(),
    });
    setOpen(true);
  }

  const send = () =>
    start(async () => {
      const result = await sendMessageAction(input);
      // On success the action leads to the list.
      if (result) {
        setState(result);
        setOpen(false);
      }
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        showPreview();
      }}
      noValidate
      className="space-y-6"
    >
      <Card title="Inhalt">
        <div className="space-y-5">
          <label className="block">
            <span className="text-sm font-medium">Titel</span>
            <input
              value={input.title}
              onChange={(e) => set({ title: e.target.value })}
              maxLength={120}
              placeholder="z. B. Unsere Betriebsferien im Januar"
              aria-invalid={errors.title ? true : undefined}
              className={`mt-1.5 ${inputClass}`}
            />
            {errors.title && <FormError>{errors.title}</FormError>}
          </label>
          <label className="block">
            <span className="text-sm font-medium">Text</span>
            <textarea
              value={input.body}
              onChange={(e) => set({ body: e.target.value })}
              rows={7}
              maxLength={4000}
              aria-invalid={errors.body ? true : undefined}
              className={`mt-1.5 ${inputClass}`}
            />
            {errors.body && <FormError>{errors.body}</FormError>}
          </label>
          <fieldset>
            <legend className="text-sm font-medium">Knopf mit Link (optional)</legend>
            <div className="mt-1.5 grid gap-3 sm:grid-cols-[1fr_1.5fr]">
              <div>
                <input
                  value={input.linkLabel}
                  onChange={(e) => set({ linkLabel: e.target.value })}
                  maxLength={40}
                  aria-label="Aufschrift des Knopfs"
                  placeholder="Aufschrift, z. B. Termin wählen"
                  aria-invalid={errors.linkLabel ? true : undefined}
                  className={inputClass}
                />
                {errors.linkLabel && <FormError>{errors.linkLabel}</FormError>}
              </div>
              <div>
                <input
                  value={input.linkUrl}
                  onChange={(e) => set({ linkUrl: e.target.value })}
                  inputMode="url"
                  autoCapitalize="none"
                  aria-label="Webadresse des Knopfs"
                  placeholder="www.adovation.de/termin"
                  aria-invalid={errors.linkUrl ? true : undefined}
                  className={inputClass}
                />
                {errors.linkUrl && <FormError>{errors.linkUrl}</FormError>}
              </div>
            </div>
          </fieldset>
        </div>
      </Card>

      <Card title="Empfänger">
        <div className="space-y-3">
          {(
            [
              ["all", `Alle aktiven Kunden (${active.length})`],
              ["some", "Nur bestimmte Kunden"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex items-center gap-3 text-sm font-medium">
              <input
                type="radio"
                name="audience"
                checked={input.audience === value}
                onChange={() => set({ audience: value })}
                className="accent-ink size-4"
              />
              {label}
            </label>
          ))}
          {input.audience === "some" && (
            <ul className="border-line divide-line mt-2 max-h-80 divide-y overflow-y-auto rounded-xl border">
              {clients.map((c) => (
                <li key={c.id}>
                  <label className="hover:bg-subtle flex items-center gap-3 px-4 py-3 text-sm">
                    <input
                      type="checkbox"
                      checked={input.clientIds.includes(c.id)}
                      onChange={(e) => toggle(c.id, e.target.checked)}
                      className="switch"
                    />
                    <span className="min-w-0 truncate">{c.name}</span>
                    {!c.active && <span className="text-muted text-xs">Pausiert</span>}
                  </label>
                </li>
              ))}
            </ul>
          )}
          {errors.clientIds && <FormError>{errors.clientIds}</FormError>}
        </div>
      </Card>

      {state.error && <FormError>{state.error}</FormError>}
      <button type="submit" className={primaryButton}>
        Vorschau ansehen
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        labelledBy="preview-title"
        className={messageDialogClass}
      >
        {preview && (
          <MessageDialogContent
            message={preview}
            titleId="preview-title"
            position="Vorschau"
            footer={
              <div className="space-y-3">
                <p className="text-muted text-[13px] leading-5">
                  Geht an {recipients}. Der Kunde sieht hier den Knopf „Verstanden“.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={send} disabled={pending} className={primaryButton}>
                    {pending ? "Wird verschickt …" : "Jetzt verschicken"}
                  </button>
                  <button type="button" onClick={() => setOpen(false)} className={secondaryButton}>
                    Zurück zum Bearbeiten
                  </button>
                </div>
              </div>
            }
          />
        )}
      </Modal>
    </form>
  );
}
