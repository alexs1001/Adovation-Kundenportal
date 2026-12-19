/** Time ranges for the report page. Month boundaries follow Berlin time. */

export const REPORT_PERIODS = [
  { value: "month", label: "Dieser Monat" },
  { value: "last_month", label: "Letzter Monat" },
  { value: "30", label: "Letzte 30 Tage" },
  { value: "90", label: "Letzte 90 Tage" },
  { value: "year", label: "Dieses Jahr" },
  { value: "all", label: "Gesamter Zeitraum" },
] as const;

export type ReportPeriod = (typeof REPORT_PERIODS)[number]["value"];

export function parseReportPeriod(value: string | undefined): ReportPeriod {
  return REPORT_PERIODS.some((p) => p.value === value) ? (value as ReportPeriod) : "month";
}

const TZ = "Europe/Berlin";

/** Offset of Berlin time from UTC in milliseconds at the given instant. */
function berlinOffset(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** UTC instant of midnight (Berlin) on the given Berlin calendar day. */
export function berlinMidnight(year: number, monthIndex: number, day: number): Date {
  const guess = new Date(Date.UTC(year, monthIndex, day));
  // Two passes handle the day a DST switch happens on.
  let result = new Date(guess.getTime() - berlinOffset(guess));
  result = new Date(guess.getTime() - berlinOffset(result));
  return result;
}

function berlinYearMonth(now: Date): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  return {
    year: Number(parts.find((p) => p.type === "year")?.value),
    month: Number(parts.find((p) => p.type === "month")?.value) - 1,
  };
}

/** [from, to) as ISO strings; null means open-ended. */
export function reportRange(
  period: ReportPeriod,
  now: Date = new Date(),
): { from: string | null; to: string | null } {
  const { year, month } = berlinYearMonth(now);
  switch (period) {
    case "month":
      return { from: berlinMidnight(year, month, 1).toISOString(), to: null };
    case "last_month":
      return {
        from: berlinMidnight(year, month - 1, 1).toISOString(),
        to: berlinMidnight(year, month, 1).toISOString(),
      };
    case "30":
    case "90":
      return { from: new Date(now.getTime() - Number(period) * 86_400_000).toISOString(), to: null };
    case "year":
      return { from: berlinMidnight(year, 0, 1).toISOString(), to: null };
    case "all":
      return { from: null, to: null };
  }
}
