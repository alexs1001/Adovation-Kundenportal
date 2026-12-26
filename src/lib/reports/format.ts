export { formatDuration } from "@/lib/metrics";

const monthFormat = new Intl.DateTimeFormat("de-DE", { month: "short", timeZone: "UTC" });
const monthYearFormat = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });

/** "Dez" for "2026-12-01". */
export const formatMonthShort = (isoDate: string) => monthFormat.format(new Date(`${isoDate}T00:00:00Z`));
/** "Dezember 2026" for "2026-12-01". */
export const formatMonthLong = (isoDate: string) => monthYearFormat.format(new Date(`${isoDate}T00:00:00Z`));
