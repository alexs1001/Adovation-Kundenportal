import { berlinMidnight } from "@/lib/reports/range";

/** Time ranges for the page performance tab: whole Berlin calendar days. */

export const PERF_PERIODS = [
  { value: "heute", label: "Heute" },
  { value: "gestern", label: "Gestern" },
  { value: "7", label: "7 Tage" },
  { value: "30", label: "30 Tage" },
  { value: "90", label: "90 Tage" },
  { value: "custom", label: "Eigener Zeitraum" },
] as const;

export type PerfPeriod = (typeof PERF_PERIODS)[number]["value"];

export const MAX_CUSTOM_DAYS = 366;

export interface PerfRange {
  period: PerfPeriod;
  /** First and last day (inclusive), YYYY-MM-DD in Berlin time. */
  firstDay: string;
  lastDay: string;
  /** All days of the range, oldest first. */
  days: string[];
  /** [from, to) as ISO instants for the database. */
  from: string;
  to: string;
  /** The equally long range right before, for comparison. */
  previous: {
    firstDay: string;
    lastDay: string;
    from: string;
    to: string;
    /**
     * Set for "heute": today is still running, so it is compared with
     * yesterday up to the same time of day. `to` then equals this instant.
     */
    cutoff: string | null;
  };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const berlinDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });

/** Today's date in Berlin, YYYY-MM-DD. */
export const berlinToday = (now: Date = new Date()) => berlinDate.format(now);

function toUtcDate(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}

export function addDays(day: string, n: number): string {
  const date = toUtcDate(day);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

export const daysBetween = (first: string, last: string) =>
  Math.round((toUtcDate(last).getTime() - toUtcDate(first).getTime()) / 86_400_000) + 1;

export function isValidDay(day: string | undefined): day is string {
  if (!day || !DAY.test(day)) return false;
  return toUtcDate(day).toISOString().slice(0, 10) === day;
}

/** Midnight (Berlin) at the start of the day, as ISO instant. */
export const midnight = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return berlinMidnight(y!, m! - 1, d!).toISOString();
};

function build(period: PerfPeriod, firstDay: string, lastDay: string): PerfRange {
  const length = daysBetween(firstDay, lastDay);
  const prevLast = addDays(firstDay, -1);
  const prevFirst = addDays(firstDay, -length);
  return {
    period,
    firstDay,
    lastDay,
    days: Array.from({ length }, (_, i) => addDays(firstDay, i)),
    from: midnight(firstDay),
    to: midnight(addDays(lastDay, 1)),
    previous: {
      firstDay: prevFirst,
      lastDay: prevLast,
      from: midnight(prevFirst),
      to: midnight(firstDay),
      cutoff: null,
    },
  };
}

/**
 * Range from the URL. "heute" is today so far, compared with yesterday up to
 * the same time; "gestern" is yesterday, compared with the day before.
 * "7"/"30"/"90" end today (today included). A custom range
 * needs valid from <= to, is cut at today and at MAX_CUSTOM_DAYS; anything
 * invalid falls back to 30 days.
 */
export function parsePerfRange(
  input: { period?: string; from?: string; to?: string },
  now: Date = new Date(),
): PerfRange {
  const today = berlinToday(now);
  if (input.period === "custom" && isValidDay(input.from) && isValidDay(input.to)) {
    const clamp = (day: string) => (day < today ? day : today);
    let first = clamp(input.from);
    let last = clamp(input.to);
    if (first > last) [first, last] = [last, first];
    if (daysBetween(first, last) > MAX_CUSTOM_DAYS) first = addDays(last, -(MAX_CUSTOM_DAYS - 1));
    return build("custom", first, last);
  }
  if (input.period === "heute") {
    const range = build("heute", today, today);
    // Same elapsed time on the previous day. Measured from midnight, so a DST
    // switch shifts the cutoff by an hour at most, never past the day.
    const elapsed = Math.max(0, now.getTime() - Date.parse(range.from));
    const cutoff = new Date(
      Math.min(Date.parse(range.previous.from) + elapsed, Date.parse(range.previous.to)),
    ).toISOString();
    return { ...range, previous: { ...range.previous, to: cutoff, cutoff } };
  }
  if (input.period === "gestern") {
    const yesterday = addDays(today, -1);
    return build("gestern", yesterday, yesterday);
  }
  const period = input.period === "7" || input.period === "90" ? input.period : "30";
  return build(period, addDays(today, -(Number(period) - 1)), today);
}
