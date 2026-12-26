"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/icons";
import { useToast } from "@/components/toast";
import { FormError, inputClass, primaryButton, secondaryButton } from "@/components/ui";
import type { LeadStatus } from "@/lib/database.types";
import { STATUS_LABELS } from "@/lib/leads/constants";
import { addLeadNote, setLeadStatus, type ActionState } from "../actions";

/** The way from lead to order, shown as steps; the other two end it. */
const STEPS: LeadStatus[] = ["new", "contacted", "appointment", "won"];
const EXITS: LeadStatus[] = ["lost", "invalid"];
const NO_CONNECTION: ActionState = {
  ok: false,
  error: "Keine Verbindung. Bitte versuchen Sie es noch einmal.",
};

export function StatusControls({
  leadId,
  status: saved,
  dealValue,
}: {
  leadId: string;
  status: LeadStatus;
  dealValue: number | null;
}) {
  // The tapped step lights up at once; if saving fails it falls back by itself.
  const [status, showStatus] = useOptimistic(saved);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editsValue, setEditsValue] = useState(false);
  const toast = useToast();
  const showWon = editsValue || status === "won";

  const save = (to: LeadStatus, value = "") => {
    setError(null);
    start(async () => {
      showStatus(to);
      const form = new FormData();
      form.set("leadId", leadId);
      form.set("status", to);
      form.set("dealValue", value);
      const result = await setLeadStatus({}, form).catch(() => NO_CONNECTION);
      if (result.error) {
        setError(result.error);
        return;
      }
      if (result.notice) {
        toast({ text: result.notice });
        return;
      }
      setEditsValue(false);
      toast({ text: to === saved ? "Auftragswert gespeichert" : `Stand: ${STATUS_LABELS[to]}` });
    });
  };
  // "Auftrag" opens the order value form first; saving that sets the status.
  const choose = (to: LeadStatus) => {
    if (to === "won") setEditsValue(true);
    else {
      setEditsValue(false);
      if (to !== saved) save(to);
    }
  };

  const reached = STEPS.indexOf(status);

  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEPS.map((s, i) => {
          const current = status === s;
          const done = reached > i;
          return (
            <li key={s} aria-current={current ? "step" : undefined} className="flex">
              <button
                type="button"
                disabled={pending || (current && s !== "won")}
                onClick={() => choose(s)}
                className={`flex w-full flex-col gap-2.5 rounded-xl border px-3.5 py-3 text-left text-sm font-medium transition-[background-color,border-color,color,transform] duration-200 active:scale-[0.98] disabled:cursor-default ${
                  current
                    ? "border-action bg-action text-on-action"
                    : done
                      ? "border-line bg-subtle hover:border-line-strong"
                      : `hover:border-muted/60 hover:bg-subtle ${s === "won" && editsValue ? "border-ok" : "border-line-strong"}`
                }`}
              >
                <span
                  key={current || done ? "on" : "off"}
                  aria-hidden
                  className={`flex size-5 items-center justify-center rounded-full text-[11px] leading-none font-semibold ${
                    current
                      ? "animate-pop bg-on-action text-action"
                      : done
                        ? "animate-pop bg-ok-soft text-ok"
                        : "border-line-strong text-muted border"
                  }`}
                >
                  {done || current ? <Icon name="check" className="size-3" /> : i + 1}
                </span>
                {STATUS_LABELS[s]}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted mr-1 text-sm">Nichts geworden?</span>
        {EXITS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={pending || status === s}
            onClick={() => choose(s)}
            className={`min-h-9 rounded-lg border px-3 text-[13px] font-medium transition active:scale-[0.98] disabled:cursor-default ${
              status === s
                ? "border-action bg-action text-on-action"
                : "border-line-strong hover:border-muted/60 hover:bg-subtle"
            }`}
          >
            {STATUS_LABELS[s]}
          </button>
        ))}
      </div>

      {showWon && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save("won", String(new FormData(e.currentTarget).get("dealValue") ?? ""));
          }}
          className="bg-ok-soft animate-rise flex flex-wrap items-end gap-3 rounded-xl p-4"
        >
          <label className="min-w-40 flex-1">
            <span className="text-ok text-sm font-medium">Auftragswert (€, netto)</span>
            <input
              name="dealValue"
              inputMode="decimal"
              autoComplete="off"
              autoFocus={editsValue}
              defaultValue={dealValue !== null ? String(dealValue).replace(".", ",") : ""}
              placeholder="z. B. 12500"
              className={`mt-1.5 ${inputClass}`}
            />
          </label>
          <button type="submit" disabled={pending} className={primaryButton}>
            Als Auftrag speichern
          </button>
        </form>
      )}

      {error && <FormError>{error}</FormError>}
    </div>
  );
}

export function NoteForm({ leadId }: { leadId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const toast = useToast();

  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setError(null);
        start(async () => {
          const result = await addLeadNote({}, data).catch(() => NO_CONNECTION);
          if (result.error) {
            setError(result.error);
            return;
          }
          if (result.notice) {
            toast({ text: result.notice });
            return;
          }
          form.current?.reset();
          toast({ text: "Notiz gespeichert" });
        });
      }}
      className="space-y-2"
    >
      <input type="hidden" name="leadId" value={leadId} />
      <textarea
        name="note"
        rows={2}
        required
        maxLength={4000}
        aria-label="Neue Notiz"
        placeholder="Notiz hinzufügen, z. B. „Rückruf Donnerstag 10 Uhr“"
        className={`${inputClass} field-sizing-content min-h-[4.25rem]`}
      />
      {error && <FormError>{error}</FormError>}
      <button type="submit" disabled={pending} className={secondaryButton}>
        {pending ? "Wird gespeichert …" : "Notiz speichern"}
      </button>
    </form>
  );
}
