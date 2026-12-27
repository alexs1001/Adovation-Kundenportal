import {
  addDays,
  berlinToday,
  daysBetween,
  isValidDay,
  MAX_CUSTOM_DAYS,
  midnight,
} from "@/lib/tracking/range";

/** Periods of the dashboard: whole Berlin calendar days, each with a period to compare with. */
export const DASHBOARD_PERIODS = [
  { value: "heute", label: "Heute" },
  { value: "7", label: "Letzte 7 Tage" },
  { value: "30", label: "Letzte 30 Tage" },
  { value: "month", label: "Dieser Monat" },
  { value: "last_month", label: "Letzter Monat" },
] as const;

export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number]["value"] | "custom";

/** One position on the time axis: an hour, a day or a week. */
export interface Bucket {
  /** On the axis, e.g. "3. Dez.". */
  label: string;
  from: number;
  to: number;
}

export interface Span {
  firstDay: string;
  lastDay: string;
  /** [from, to) as ISO instants. */
  from: string;
  to: string;
  buckets: Bucket[];
}

export interface DashboardRange extends Span {
  period: DashboardPeriod;
  unit: "hour" | "day" | "week";
  /** The same time in about ten steps, for the small trends: calmer than single days. */
  trendBuckets: Bucket[];
  /** The period before. For "heute" it ends at the same time yesterday, its buckets cover the whole day. */
  previous: Span;
}

const day = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short", timeZone: "UTC" });
export const shortDay = (iso: string) => day.format(new Date(`${iso}T00:00:00Z`));

/** Above this many days the axis counts in weeks. */
const MAX_DAILY = 62;

function buckets(first: string, last: string, unit: DashboardRange["unit"]): Bucket[] {
  if (unit === "hour") {
    const start = Date.parse(midnight(first));
    const end = Date.parse(midnight(addDays(first, 1)));
    // 23 or 25 on the days the clock changes.
    const hours = Math.round((end - start) / 3_600_000);
    return Array.from({ length: hours }, (_, i) => {
      const from = start + i * 3_600_000;
      return { label: `${hourOf(from)} Uhr`, from, to: from + 3_600_000 };
    });
  }
  const step = unit === "week" ? 7 : 1;
  const result: Bucket[] = [];
  for (let d = first; d <= last; d = addDays(d, step)) {
    const end = addDays(d, step - 1) < last ? addDays(d, step - 1) : last;
    result.push({
      label: step === 1 ? shortDay(d) : `ab ${shortDay(d)}`,
      from: Date.parse(midnight(d)),
      to: Date.parse(midnight(addDays(end, 1))),
    });
  }
  return result;
}

const berlinHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  hour: "numeric",
  hourCycle: "h23",
});
const hourOf = (at: number) => Number(berlinHour.format(at));

const span = (firstDay: string, lastDay: string, unit: DashboardRange["unit"]): Span => ({
  firstDay,
  lastDay,
  from: midnight(firstDay),
  to: midnight(addDays(lastDay, 1)),
  buckets: buckets(firstDay, lastDay, unit),
});

const TREND_STEPS = 10;
function trend(list: Bucket[]): Bucket[] {
  const size = Math.ceil(list.length / TREND_STEPS);
  if (size === 1) return list;
  // Full groups at the end: a short last step would look like a fall.
  const skip = list.length % size;
  const groups = skip > 0 ? [list.slice(0, skip)] : [];
  for (let i = skip; i < list.length; i += size) groups.push(list.slice(i, i + size));
  return groups.map((g) => ({
    label: `${g[0]!.label.replace(/^ab /, "")} – ${g.at(-1)!.label.replace(/^ab /, "")}`,
    from: g[0]!.from,
    to: g.at(-1)!.to,
  }));
}

const monthStart = (d: string) => `${d.slice(0, 7)}-01`;

/** Range from the URL; anything invalid falls back to 30 days. */
export function parseDashboardRange(
  input: { period?: string; from?: string; to?: string },
  now: Date = new Date(),
): DashboardRange {
  const today = berlinToday(now);

  if (input.period === "heute") {
    const current = span(today, today, "hour");
    const yesterday = addDays(today, -1);
    const previous = span(yesterday, yesterday, "hour");
    const elapsed = now.getTime() - Date.parse(current.from);
    const cutoff = Math.min(Date.parse(previous.from) + elapsed, Date.parse(previous.to));
    return {
      ...current,
      period: "heute",
      unit: "hour",
      trendBuckets: trend(current.buckets),
      previous: { ...previous, to: new Date(cutoff).toISOString() },
    };
  }

  let period: DashboardPeriod = "30";
  let first = addDays(today, -29);
  let last = today;
  let before: [string, string] | null = null;

  if (input.period === "7") {
    period = "7";
    first = addDays(today, -6);
  } else if (input.period === "month") {
    period = "month";
    first = monthStart(today);
    // The same days of the month before; it may be shorter.
    const lastOfPrevious = addDays(first, -1);
    const prevFirst = monthStart(lastOfPrevious);
    const sameDay = addDays(prevFirst, daysBetween(first, today) - 1);
    before = [prevFirst, sameDay < lastOfPrevious ? sameDay : lastOfPrevious];
  } else if (input.period === "last_month") {
    period = "last_month";
    last = addDays(monthStart(today), -1);
    first = monthStart(last);
    const lastOfPrevious = addDays(first, -1);
    before = [monthStart(lastOfPrevious), lastOfPrevious];
  } else if (input.period === "custom" && isValidDay(input.from) && isValidDay(input.to)) {
    period = "custom";
    const clamp = (d: string) => (d < today ? d : today);
    [first, last] = [clamp(input.from), clamp(input.to)].sort() as [string, string];
    if (daysBetween(first, last) > MAX_CUSTOM_DAYS) first = addDays(last, -(MAX_CUSTOM_DAYS - 1));
  }

  const length = daysBetween(first, last);
  const unit = length > MAX_DAILY ? "week" : "day";
  const [prevFirst, prevLast] = before ?? [addDays(first, -length), addDays(first, -1)];
  const current = span(first, last, unit);
  return {
    ...current,
    period,
    unit,
    trendBuckets: trend(current.buckets),
    previous: span(prevFirst, prevLast, unit),
  };
}

/** "26. Nov. – 25. Dez." */
export const spanText = ({ firstDay, lastDay }: Pick<Span, "firstDay" | "lastDay">) =>
  firstDay === lastDay ? shortDay(firstDay) : `${shortDay(firstDay)} – ${shortDay(lastDay)}`;
