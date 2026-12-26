/**
 * Name the portal greets a user with. Users set it themselves under "Mein Zugang"; it is
 * kept in the Supabase user metadata, because `profiles` can only be changed by admins.
 * It only steers the interface, never permissions (same pattern as lib/password.ts).
 */
export const DISPLAY_NAME_KEY = "display_name";
export const DISPLAY_NAME_MAX = 80;

export function displayNameOf(
  metadata: Record<string, unknown> | null | undefined,
  fullName: string | null,
): string | null {
  const own = metadata?.[DISPLAY_NAME_KEY];
  return (typeof own === "string" && own.trim()) || fullName?.trim() || null;
}

const TITLES = /^(herrn?|frau|dr|prof|dipl|ing|med|h\.?c)\.?$/i;

/** "Dr. Thomas Müller" → "Thomas". Null if there is no usable name. */
export function firstName(name: string | null): string | null {
  const words = name?.split(/\s+/).filter((w) => w && !w.split("-").every((p) => TITLES.test(p))) ?? [];
  const first = words[0];
  if (!first || first.includes("@")) return null;
  // "Müller, Thomas"
  if (first.endsWith(",")) return words[1] ?? null;
  return first;
}

const berlinHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  hour: "2-digit",
  hourCycle: "h23",
});

/** Greeting for the time of day in Germany. */
export function greeting(now: Date): string {
  const hour = Number(berlinHour.format(now));
  if (hour >= 5 && hour < 11) return "Guten Morgen";
  if (hour >= 11 && hour < 18) return "Guten Tag";
  return "Guten Abend";
}
