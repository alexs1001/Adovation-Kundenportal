// Pure helpers for the lead list query. Kept free of server-only imports so they can be unit tested.

export type Period = "7" | "30" | "month" | "all";

const TZ = "Europe/Berlin";

/** Offset of Berlin wall-clock time to UTC at the given instant, in ms. */
function berlinOffsetMs(at: Date): number {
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
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const wall = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return wall - Math.floor(at.getTime() / 1000) * 1000;
}

/** Midnight on the 1st of the current month in Berlin, as a UTC instant. */
export function berlinMonthStart(now: Date = new Date()): Date {
  const wallNow = new Date(now.getTime() + berlinOffsetMs(now));
  const firstAsUtc = Date.UTC(wallNow.getUTCFullYear(), wallNow.getUTCMonth(), 1);
  // DST never switches at midnight, so the offset at the 1st is unambiguous.
  return new Date(firstAsUtc - berlinOffsetMs(new Date(firstAsUtc)));
}

/** Lower bound of created_at for a period filter, or null for "all". */
export function periodStart(period: Period, now: Date = new Date()): string | null {
  if (period === "all") return null;
  if (period === "month") return berlinMonthStart(now).toISOString();
  return new Date(now.getTime() - Number(period) * 86_400_000).toISOString();
}

/**
 * PostgREST `or` filter for the search box. Phone numbers are stored as typed
 * ("0170 1234567"), so a search made of digits also matches when the stored
 * number has spaces, slashes or dashes between them.
 * `q` must already be stripped of PostgREST control characters.
 */
export function searchFilter(q: string): string {
  const like = `%${q}%`;
  const digits = q.replace(/[\s/.\-+]/g, "");
  // Regex: the digits in order, with only non-digits (separators) between them.
  const phone = /^\d{3,}$/.test(digits)
    ? `phone.match.${digits.split("").join("[^0-9]*")}`
    : `phone.ilike.${like}`;
  return `name.ilike.${like},${phone},postal_code.ilike.${like},email.ilike.${like}`;
}
