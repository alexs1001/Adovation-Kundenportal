"use client";

import { useActionState, useState } from "react";
import type { LeadStatus } from "@/lib/database.types";
import { STATUS_LABELS } from "@/lib/leads/constants";
import { addLeadNote, setLeadStatus, type ActionState } from "../actions";

const QUICK_STATUSES: LeadStatus[] = ["contacted", "appointment", "won", "lost", "new", "invalid"];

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

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {QUICK_STATUSES.map((s) =>
          s === "won" ? (
            <button
              key={s}
              type="button"
              onClick={() => setShowWon(true)}
              className={`rounded-xl border px-3 py-3 text-sm font-medium transition ${
                status === s ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 hover:bg-zinc-50"
              }`}
            >
              {STATUS_LABELS[s]}
            </button>
          ) : (
            <form key={s} action={action}>
              <input type="hidden" name="leadId" value={leadId} />
              <input type="hidden" name="status" value={s} />
              <button
                type="submit"
                disabled={pending || status === s}
                className={`w-full rounded-xl border px-3 py-3 text-sm font-medium transition disabled:cursor-default ${
                  status === s ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 hover:bg-zinc-50"
                }`}
              >
                {STATUS_LABELS[s]}
              </button>
            </form>
          ),
        )}
      </div>

      {showWon && (
        <form action={action} className="flex flex-wrap items-end gap-2 rounded-2xl bg-emerald-50 p-4">
          <input type="hidden" name="leadId" value={leadId} />
          <input type="hidden" name="status" value="won" />
          <label className="min-w-40 flex-1">
            <span className="text-sm font-medium text-emerald-900">Auftragswert (€, netto)</span>
            <input
              name="dealValue"
              inputMode="decimal"
              defaultValue={dealValue !== null ? String(dealValue).replace(".", ",") : ""}
              placeholder="z. B. 12500"
              className="mt-1 block w-full rounded-xl border border-emerald-200 bg-white px-3 py-2.5 text-base outline-none focus:ring-4 focus:ring-emerald-200"
            />
          </label>
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60"
          >
            Als Auftrag speichern
          </button>
        </form>
      )}

      {state.error && (
        <p className="text-sm text-red-600" role="alert">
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
        className="focus:border-accent focus:ring-accent/20 block w-full rounded-xl border border-zinc-200 px-3 py-2.5 text-base outline-none focus:ring-4"
      />
      {state.error && (
        <p className="text-sm text-red-600" role="alert">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-60"
      >
        Notiz speichern
      </button>
    </form>
  );
}
