const TZ = "Europe/Berlin";

const dateTime = new Intl.DateTimeFormat("de-DE", {
  timeZone: TZ,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const dateOnly = new Intl.DateTimeFormat("de-DE", {
  timeZone: TZ,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const percent = new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 0 });

export const formatDateTime = (iso: string) => `${dateTime.format(new Date(iso))} Uhr`;
export const formatDate = (iso: string) => dateOnly.format(new Date(iso));
export const formatCurrency = (value: number) => currency.format(value);
export const formatPercent = (part: number, total: number) =>
  total > 0 ? percent.format(part / total) : "–";

/** "vor 5 Min.", "vor 3 Std.", "gestern", else the date. */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const diffMin = Math.round((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (diffMin < 1) return "gerade eben";
  if (diffMin < 60) return `vor ${diffMin} Min.`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `vor ${diffH} Std.`;
  if (diffH < 48) return "gestern";
  return formatDate(iso);
}

/** Strips everything but digits and a leading + for tel: links. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
