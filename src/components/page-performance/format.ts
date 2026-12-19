import type { Change } from "@/lib/tracking/performance";

const int = new Intl.NumberFormat("de-DE");
const pct = new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 1 });
const one = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1, signDisplay: "exceptZero" });
const dayShort = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short", timeZone: "UTC" });
const dayLong = new Intl.DateTimeFormat("de-DE", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export const formatInt = (n: number) => int.format(n);
export const formatRate = (r: number | null) => (r === null ? "–" : pct.format(r));
/** "3. Dez." for "2026-12-03". */
export const formatDay = (day: string) => dayShort.format(new Date(`${day}T00:00:00Z`));
export const formatDayLong = (day: string) => dayLong.format(new Date(`${day}T00:00:00Z`));

export function formatChange(c: Change): { text: string; direction: "up" | "down" | "flat" } | null {
  switch (c.kind) {
    case "none":
      return null;
    case "new":
      return { text: "neu", direction: "up" };
    case "percent":
    case "points": {
      const rounded = Math.round(c.value * 10) / 10;
      const unit = c.kind === "percent" ? " %" : " Pkt.";
      return {
        text: `${one.format(rounded)}${unit}`,
        direction: rounded > 0 ? "up" : rounded < 0 ? "down" : "flat",
      };
    }
  }
}
