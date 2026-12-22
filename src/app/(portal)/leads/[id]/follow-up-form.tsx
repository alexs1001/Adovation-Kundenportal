"use client";

import { useActionState, useState } from "react";
import { Icon } from "@/components/icons";
import { controlClass, inputClass, primaryButton, secondaryButton } from "@/components/ui";
import {
  describeDue,
  FOLLOW_UP_MAX_DAYS,
  FOLLOW_UP_NOTE_MAX,
  formatDay,
  formatDayLong,
  QUICK_DAYS,
} from "@/lib/leads/follow-up";
import { addDays } from "@/lib/tracking/range";
import { setFollowUp, type ActionState } from "../actions";

const CHOICES = [{ days: 0, label: "Heute" }, ...QUICK_DAYS];

/** Shows the follow-up of a lead, or the form to plan one. Remount it (key) when the follow-up changes. */
export function FollowUpForm({
  leadId,
  day,
  note,
  today,
}: {
  leadId: string;
  day: string | null;
  note: string | null;
  today: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setFollowUp, {});
  const [editing, setEditing] = useState(day === null);
  const [picked, setPicked] = useState(day !== null && day >= today ? day : "");
  const [text, setText] = useState(note ?? "");

  const error = state.error && (
    <p className="text-bad text-sm" role="alert">
      {state.error}
    </p>
  );

  if (day !== null && !editing) {
    const due = day <= today;
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-medium">
              {formatDayLong(day)}
              {(due || day === addDays(today, 1)) && (
                <span className={`text-[13px] ${day < today ? "text-bad" : "text-muted"}`}>
                  {describeDue(day, today)}
                </span>
              )}
            </p>
            {note && <p className="text-muted mt-0.5 text-sm break-words">{note}</p>}
          </div>
          <div className="flex gap-2">
            <form action={action}>
              <input type="hidden" name="leadId" value={leadId} />
              <button type="submit" disabled={pending} className={secondaryButton}>
                {due && <Icon name="check" className="size-4" />}
                {due ? "Erledigt" : "Entfernen"}
              </button>
            </form>
            <button type="button" onClick={() => setEditing(true)} className={secondaryButton}>
              Ändern
            </button>
          </div>
        </div>
        {error}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="leadId" value={leadId} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {CHOICES.map((c) => {
          const value = addDays(today, c.days);
          const active = picked === value;
          return (
            <button
              key={c.days}
              type="button"
              aria-pressed={active}
              onClick={() => setPicked(value)}
              className={`rounded-lg border px-3.5 py-2.5 text-left text-sm font-medium transition ${
                active
                  ? "border-accent bg-accent-soft text-accent-text"
                  : "border-line-strong hover:border-accent hover:text-accent-text"
              }`}
            >
              {c.label}
              <span className={`block text-xs font-normal ${active ? "" : "text-muted"}`}>
                {formatDay(value)}
              </span>
            </button>
          );
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
        <label>
          <span className="text-sm font-medium">Datum</span>
          <input
            type="date"
            name="day"
            required
            min={today}
            max={addDays(today, FOLLOW_UP_MAX_DAYS)}
            value={picked}
            onChange={(e) => setPicked(e.target.value)}
            className={`mt-1.5 w-full ${controlClass}`}
          />
        </label>
        <label>
          <span className="text-sm font-medium">Was ist zu tun?</span>
          <input
            name="note"
            maxLength={FOLLOW_UP_NOTE_MAX}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="z. B. Angebot nachfassen (freiwillig)"
            className={`mt-1.5 ${inputClass}`}
          />
        </label>
      </div>
      {error}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={primaryButton}>
          Wiedervorlage speichern
        </button>
        {day !== null && (
          <button type="button" onClick={() => setEditing(false)} className={secondaryButton}>
            Abbrechen
          </button>
        )}
      </div>
    </form>
  );
}
