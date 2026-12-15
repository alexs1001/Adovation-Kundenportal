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

/**
 * tel: link target: digits and a leading +. In international numbers the
 * German trunk zero written as "(0)" is dropped, "+49 (0)170" dials +49170.
 */
export function telHref(phone: string): string {
  const trimmed = phone.trim();
  const international = trimmed.startsWith("+") || trimmed.startsWith("00");
  const withoutTrunk = international ? trimmed.replace(/\(\s*0\s*\)/g, "") : trimmed;
  const digits = withoutTrunk.replace(/\D/g, "");
  return `tel:${trimmed.startsWith("+") ? "+" : ""}${digits}`;
}

/**
 * Parses an amount typed by a German user. Accepts "12500", "12.500",
 * "12.500,50", "12500,50" and also "12500.50" (decimal point). A dot followed
 * by exactly three digits counts as thousands separator. Returns null if the
 * input is not a number.
 */
export function parseDecimal(input: string): number | null {
  const value = input.trim().replace(/\s|€/g, "");
  if (value === "") return null;
  let normalized: string;
  if (value.includes(",")) {
    // German format: dots are thousands separators, the comma is the decimal mark.
    if (!/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(value)) return null;
    normalized = value.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(value)) {
    normalized = value.replace(/\./g, "");
  } else if (/^-?\d+(\.\d+)?$/.test(value)) {
    normalized = value;
  } else {
    return null;
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}
