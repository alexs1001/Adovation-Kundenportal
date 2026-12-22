"use client";

import { Fragment, useActionState, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { inputClass, primaryButton, secondaryButton } from "@/components/ui";
import type { LeadStatus } from "@/lib/database.types";
import { STATUS_LABELS } from "@/lib/leads/constants";
import { addLeadNote, setLeadStatus, type ActionState } from "../actions";

/** The way from lead to order, shown as steps; the other two end it. */
const STEPS: LeadStatus[] = ["new", "contacted", "appointment", "won"];
const EXITS: LeadStatus[] = ["lost", "invalid"];

export function StatusControls({
  leadId,
  status,
  dealValue,
}: {
  leadId: string;
  status: LeadStatus;
  dealValue: number | null;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setLeadStatus, {});
  const [showWon, setShowWon] = useState(status === "won");

  const reached = STEPS.indexOf(status);

  const statusButton = (s: LeadStatus, className: string, content: ReactNode) =>
    s === "won" ? (
      // Opens the order value form first; saving that sets the status.
      <button type="button" onClick={() => setShowWon(true)} className={className}>
        {content}
      </button>
    ) : (
      <form action={action} className="contents">
        <input type="hidden" name="leadId" value={leadId} />
        <input type="hidden" name="status" value={s} />
        <button type="submit" disabled={pending || status === s} className={className}>
          {content}
        </button>
      </form>
    );

  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEPS.map((s, i) => {
          const current = status === s;
          const done = reached > i;
          return (
            <li key={s} aria-current={current ? "step" : undefined} className="flex">
              {statusButton(
                s,
                `flex w-full flex-col gap-3 rounded-lg border px-3.5 py-3 text-left text-sm font-medium transition disabled:cursor-default ${
                  current
                    ? "border-accent bg-accent text-white"
                    : done
                      ? "border-line bg-subtle text-ink hover:border-line-strong"
                      : "border-line-strong hover:border-accent hover:text-accent-text"
                }`,
                <>
                  <span
                    aria-hidden
                    className={`flex size-5 items-center justify-center rounded-full border text-[11px] leading-none font-semibold ${
                      current ? "border-white" : done ? "border-ok text-ok" : "border-line-strong text-muted"
                    }`}
                  >
                    {done || current ? <Icon name="check" className="size-3" /> : i + 1}
                  </span>
                  {STATUS_LABELS[s]}
                </>,
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted mr-1 text-sm">Nichts geworden?</span>
        {EXITS.map((s) => (
          <Fragment key={s}>
            {statusButton(
              s,
              `rounded-lg border px-3 py-2 text-sm font-medium transition disabled:cursor-default ${
                status === s ? "border-ink bg-ink text-background" : "border-line-strong hover:bg-subtle"
              }`,
              STATUS_LABELS[s],
            )}
          </Fragment>
        ))}
      </div>

      {showWon && (
        <form action={action} className="bg-ok-soft flex flex-wrap items-end gap-3 rounded-xl p-4">
          <input type="hidden" name="leadId" value={leadId} />
          <input type="hidden" name="status" value="won" />
          <label className="min-w-40 flex-1">
            <span className="text-ok text-sm font-medium">Auftragswert (€, netto)</span>
            <input
              name="dealValue"
              inputMode="decimal"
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

      {state.error && (
        <p className="text-bad text-sm" role="alert">
          {state.error}
        </p>
      )}
    </div>
  );
}

export function NoteForm({ leadId }: { leadId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    async (prev: ActionState, formData: FormData) => {
      const result = await addLeadNote(prev, formData);
      if (result.ok) (document.getElementById("note-input") as HTMLTextAreaElement | null)?.form?.reset();
      return result;
    },
    {},
  );
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="leadId" value={leadId} />
      <textarea
        id="note-input"
        name="note"
        rows={3}
        required
        maxLength={4000}
        placeholder="Notiz hinzufügen, z. B. „Rückruf Donnerstag 10 Uhr“"
        className={inputClass}
      />
      {state.error && (
        <p className="text-bad text-sm" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={secondaryButton}>
        Notiz speichern
      </button>
    </form>
  );
}
