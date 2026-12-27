"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { addDays, daysBetween, MAX_CUSTOM_DAYS } from "@/lib/tracking/range";
import { Icon } from "./icons";
import { usePendingNavigation } from "./pending";
import { Popover } from "./popover";
import { primaryButton, secondaryButton } from "./ui";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const monthName = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = new Intl.DateTimeFormat("de-DE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const shortDay = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
  timeZone: "UTC",
});
const date = (day: string) => new Date(`${day}T00:00:00Z`);
const firstOfMonth = (day: string) => `${day.slice(0, 7)}-01`;
const nextMonth = (first: string) => firstOfMonth(addDays(first, 31));
const previousMonth = (first: string) => firstOfMonth(addDays(first, -1));

export interface RangePickerProps {
  /** Page with all other filters, e.g. "/dashboard?client=…"; period, from and to are added. */
  base: string;
  period: string;
  presets: readonly { value: string; label: string }[];
  /** Selected days, first and last. */
  from: string;
  to: string;
  /** Today in Germany; later days cannot be chosen. */
  today: string;
}

/** Period of a page: presets and any range of days in one menu, a bottom sheet on phones. */
export function RangePicker({ base, period, presets, from, to, today }: RangePickerProps) {
  const { navigate } = usePendingNavigation();
  const go = (params: string) => navigate(`${base}${base.includes("?") ? "&" : "?"}${params}`);
  const text =
    presets.find((p) => p.value === period)?.label ??
    `${shortDay.format(date(from))} – ${shortDay.format(date(to))}`;

  return (
    <Popover
      label="Zeitraum"
      align="end"
      triggerClass={`${secondaryButton} data-[open=true]:bg-subtle`}
      trigger={
        <>
          <Icon name="calendar" className="text-muted size-4" />
          <span className="sr-only">Zeitraum: </span>
          <span className="tabular-nums">{text}</span>
          <Icon name="down" className="text-muted -mr-1 size-4" />
        </>
      }
    >
      {(close) => (
        <div className="flex flex-col sm:flex-row">
          <div
            role="group"
            aria-label="Schnellauswahl"
            className="border-line grid grid-cols-2 gap-0.5 p-2 max-sm:border-b sm:flex sm:w-44 sm:flex-col sm:border-r"
          >
            {presets.map((p) => (
              <button
                key={p.value}
                type="button"
                aria-pressed={p.value === period}
                onClick={() => {
                  close();
                  go(`period=${p.value}`);
                }}
                className="hover:bg-hover aria-pressed:bg-press flex min-h-10 items-center justify-between gap-2 rounded-lg px-2.5 text-left text-sm font-medium transition-colors sm:min-h-8.5"
              >
                {p.label}
                {p.value === period && <Icon name="check" className="text-accent-text size-4" />}
              </button>
            ))}
          </div>
          <Calendar
            key={`${from}${to}`}
            from={from}
            to={to}
            today={today}
            onApply={(first, last) => {
              close();
              go(`period=custom&from=${first}&to=${last}`);
            }}
          />
        </div>
      )}
    </Popover>
  );
}

function Calendar({
  from,
  to,
  today,
  onApply,
}: {
  from: string;
  to: string;
  today: string;
  onApply: (from: string, to: string) => void;
}) {
  const [month, setMonth] = useState(firstOfMonth(to));
  const [start, setStart] = useState(from);
  /** null while the second day is still open. */
  const [end, setEnd] = useState<string | null>(to);
  const [hover, setHover] = useState<string | null>(null);
  /** The one day Tab reaches; arrow keys move it. */
  const [cursor, setCursor] = useState(to);
  const grid = useRef<HTMLDivElement>(null);

  const other = end ?? hover ?? start;
  const [first, last] = start <= other ? [start, other] : [other, start];
  const tooLong = daysBetween(first, last) > MAX_CUSTOM_DAYS;

  const pick = (day: string) => {
    setCursor(day);
    if (end !== null) {
      setStart(day);
      setEnd(null);
      setHover(null);
    } else setEnd(day);
  };
  const show = (m: string) => {
    setMonth(m);
    const day = `${m.slice(0, 8)}01`;
    setCursor(day <= today ? day : today);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = addDays(cursor, step);
    if (next > today) return;
    setCursor(next);
    setMonth(firstOfMonth(next));
    if (end === null) setHover(next);
    requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus());
  };

  const offset = (date(month).getUTCDay() + 6) % 7;
  const days = Array.from({ length: daysBetween(month, addDays(nextMonth(month), -1)) }, (_, i) =>
    addDays(month, i),
  );
  const arrow =
    "text-muted hover:bg-hover hover:text-ink flex size-9 items-center justify-center rounded-lg transition-colors disabled:pointer-events-none disabled:opacity-30 sm:size-8";

  return (
    <div className="p-3 sm:w-72">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Voriger Monat"
          onClick={() => show(previousMonth(month))}
          className={arrow}
        >
          <Icon name="back" className="size-4" />
        </button>
        <p aria-live="polite" className="text-sm font-medium">
          {monthName.format(date(month))}
        </p>
        <button
          type="button"
          aria-label="Nächster Monat"
          disabled={nextMonth(month) > today}
          onClick={() => show(nextMonth(month))}
          className={arrow}
        >
          <Icon name="chevron" className="size-4" />
        </button>
      </div>
      <div aria-hidden className="text-muted grid grid-cols-7 text-center text-[11px] leading-6">
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div
        ref={grid}
        role="group"
        aria-label={end === null ? "Letzten Tag wählen" : "Ersten Tag wählen"}
        onKeyDown={onKeyDown}
        onPointerLeave={() => setHover(null)}
        className="grid min-h-60 grid-cols-7 content-start gap-y-0.5 sm:min-h-[13.75rem]"
      >
        {days.map((day, i) => {
          const edge = day === first || day === last;
          const inside = day >= first && day <= last;
          return (
            <span
              key={day}
              style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
              className={`flex justify-center ${inside ? "bg-accent-soft" : ""} ${day === first ? "rounded-l-lg" : ""} ${
                day === last ? "rounded-r-lg" : ""
              }`}
            >
              <button
                type="button"
                data-day={day}
                disabled={day > today}
                tabIndex={day === cursor ? 0 : -1}
                aria-pressed={inside}
                aria-label={dayName.format(date(day))}
                aria-current={day === today ? "date" : undefined}
                onClick={() => pick(day)}
                onPointerEnter={() => end === null && setHover(day)}
                className={`h-9.5 w-full rounded-lg text-[13px] tabular-nums transition-colors disabled:opacity-30 sm:h-8.5 ${
                  edge ? "bg-accent font-medium text-white" : inside ? "text-accent-text" : "hover:bg-hover"
                } ${day === today && !edge ? "font-semibold underline decoration-2 underline-offset-4" : ""}`}
              >
                {Number(day.slice(8))}
              </button>
            </span>
          );
        })}
      </div>
      <div className="border-line mt-3 flex items-center justify-between gap-3 border-t pt-3">
        <p className="text-muted text-xs tabular-nums">
          {tooLong
            ? "Höchstens ein Jahr"
            : end === null
              ? "Letzten Tag wählen"
              : `${shortDay.format(date(first))} – ${shortDay.format(date(last))}`}
        </p>
        <button
          type="button"
          disabled={end === null || tooLong}
          onClick={() => onApply(first, last)}
          className={primaryButton}
        >
          Anzeigen
        </button>
      </div>
    </div>
  );
}
