import type { LeadStatus } from "@/lib/database.types";
import { addDays, daysBetween } from "@/lib/tracking/range";

/** Follow-ups ("Wiedervorlage"). Days are Berlin calendar days, YYYY-MM-DD. */

export const FOLLOW_UP_NOTE_MAX = 200;
/** Furthest day that can be picked, in days from today. */
export const FOLLOW_UP_MAX_DAYS = 730;

/** Leads that still need work. Closed leads have no follow-up. */
export const OPEN_STATUSES = ["new", "contacted", "appointment"] as const satisfies readonly LeadStatus[];

export const isOpenStatus = (status: LeadStatus) => (OPEN_STATUSES as readonly LeadStatus[]).includes(status);

export const QUICK_DAYS = [
  { days: 1, label: "Morgen" },
  { days: 3, label: "In 3 Tagen" },
  { days: 7, label: "In 1 Woche" },
] as const;

// The day is a plain calendar date, so it is formatted at UTC midnight.
const weekdayDate = new Intl.DateTimeFormat("de-DE", {
  timeZone: "UTC",
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
});
const longDate = new Intl.DateTimeFormat("de-DE", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);

/** "Mi., 23.12." */
export const formatDay = (day: string) => weekdayDate.format(toDate(day));
/** "Mittwoch, 23. Dezember" */
export const formatDayLong = (day: string) => longDate.format(toDate(day));

/** When a follow-up is due, seen from today: "heute", "seit 2 Tagen überfällig", "morgen", else the day. */
export function describeDue(day: string, today: string): string {
  const diff = daysBetween(today, day) - 1;
  if (diff === 0) return "heute";
  if (diff === 1) return "morgen";
  if (diff === -1) return "seit gestern überfällig";
  if (diff < 0) return `seit ${-diff} Tagen überfällig`;
  return formatDay(day);
}

/** A day the user may pick: a real date from today up to FOLLOW_UP_MAX_DAYS ahead. */
export function isValidFollowUpDay(day: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = toDate(day);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) return false;
  return day >= today && day <= addDays(today, FOLLOW_UP_MAX_DAYS);
}
