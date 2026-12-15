/** "12 Min.", "3 Std.", "2 Tage" for a duration in minutes. */
export function formatDuration(minutes: number | null): string {
  if (minutes === null) return "–";
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} Min.`;
  const hours = minutes / 60;
  if (hours < 48) return `${Math.round(hours)} Std.`;
  return `${Math.round(hours / 24)} Tage`;
}

const monthFormat = new Intl.DateTimeFormat("de-DE", { month: "short", timeZone: "UTC" });
const monthYearFormat = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });

/** "Dez" for "2026-12-01". */
export const formatMonthShort = (isoDate: string) => monthFormat.format(new Date(`${isoDate}T00:00:00Z`));
/** "Dezember 2026" for "2026-12-01". */
export const formatMonthLong = (isoDate: string) => monthYearFormat.format(new Date(`${isoDate}T00:00:00Z`));
