/** Health and key figures of one tracked site for the admin overview. Pure, no I/O. */

export const STALE_AFTER_HOURS = 72;

export type SiteHealth =
  { kind: "no_domain" } | { kind: "never" } | { kind: "stale"; days: number } | { kind: "ok" };

export function siteHealth(
  site: { domains: readonly string[] },
  lastEventAt: string | null,
  now: Date = new Date(),
): SiteHealth {
  if (site.domains.length === 0) return { kind: "no_domain" };
  if (!lastEventAt) return { kind: "never" };
  const hours = (now.getTime() - new Date(lastEventAt).getTime()) / 3_600_000;
  return hours > STALE_AFTER_HOURS ? { kind: "stale", days: Math.floor(hours / 24) } : { kind: "ok" };
}

export function healthLabel(h: SiteHealth): string {
  switch (h.kind) {
    case "no_domain":
      return "Keine Domain eingetragen";
    case "never":
      return "Noch keine Besuche";
    case "stale":
      return `Seit ${h.days} Tagen keine Besuche`;
    case "ok":
      return "Läuft";
  }
}

interface Counts {
  visits: number;
  formSubmits: number;
  bookingViews: number;
  bookings: number;
}

/**
 * Conversion of a site: bookings per visitor if the site reports booking
 * steps (in either period), else submitted forms per visitor.
 */
export function siteConversion(
  cur: Counts,
  prev: Counts,
): { goal: "bookings" | "forms"; current: number | null; previous: number | null } {
  const bookings = cur.bookingViews + cur.bookings + prev.bookingViews + prev.bookings > 0;
  const pick = (c: Counts) => (bookings ? c.bookings : c.formSubmits);
  return {
    goal: bookings ? "bookings" : "forms",
    current: cur.visits > 0 ? pick(cur) / cur.visits : null,
    previous: prev.visits > 0 ? pick(prev) / prev.visits : null,
  };
}
