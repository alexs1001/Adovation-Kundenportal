/** How a figure is written. Shared by server pages, tiles and charts. */
export type MetricKind = "int" | "currency" | "percent" | "duration";

const int = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 1 });
const percentRound = new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 0 });

/** "12 Min.", "3 Std.", "2 Tage" for a duration in minutes. */
export function formatDuration(minutes: number | null): string {
  if (minutes === null) return "–";
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} Min.`;
  const hours = minutes / 60;
  if (hours < 48) return `${Math.round(hours)} Std.`;
  return `${Math.round(hours / 24)} Tage`;
}

/** Amounts are rounded to whole euros here; exact values are on the lead. */
export function formatMetric(value: number | null, kind: MetricKind): string {
  if (value === null) return "–";
  switch (kind) {
    case "int":
      return int.format(value);
    case "currency":
      return euro.format(value);
    case "percent":
      // One decimal where it matters: 3,4 % and 3,9 % are a different result, 71 % and 71,2 % are not.
      return (Math.abs(value) < 0.1 ? percent : percentRound).format(value);
    case "duration":
      return formatDuration(value);
  }
}
