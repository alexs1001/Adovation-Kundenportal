import { StatStrip, type Stat } from "@/components/ui";
import { formatMetric } from "@/lib/metrics";
import { change } from "@/lib/tracking/performance";
import type { pageResults } from "@/lib/tracking/results";
import { formatChange, formatInt, formatRate } from "./format";

export const delta = (
  kind: "count" | "rate",
  current: number | null,
  previous: number | null,
): NonNullable<Stat["delta"]> =>
  formatChange(change({ kind, current, previous })) ?? { text: "kein Vergleich möglich", direction: "flat" };

/** What campaign and website have in common: visitors, requests and what became of them. */
export function ResultStrip({
  results: { current, previous, fromLeads },
  extra = [],
}: {
  results: ReturnType<typeof pageResults>;
  /** Figures between requests and orders. */
  extra?: Stat[];
}) {
  return (
    <StatStrip
      stats={[
        {
          label: "Besucher",
          value: formatInt(current.visits),
          hint: "jeder zählt einmal pro Tag",
          delta: delta("count", current.visits, previous.visits),
        },
        {
          label: "Anfragen",
          value: formatInt(current.requests),
          hint: fromLeads ? "Leads von hier" : "abgeschickte Formulare",
          delta: delta("count", current.requests, previous.requests),
        },
        {
          label: "Anfragequote",
          value: formatRate(current.rate),
          hint: "Anfragen je Besucher",
          delta: delta("rate", current.rate, previous.rate),
        },
        ...extra,
        {
          label: "Aufträge",
          value: formatInt(current.won),
          hint: "aus diesen Anfragen",
          delta: delta("count", current.won, previous.won),
        },
        {
          label: "Auftragswert",
          value: formatMetric(current.wonValue, "currency"),
          hint: "aus diesen Anfragen",
          delta: delta("count", current.wonValue, previous.wonValue),
        },
      ]}
    />
  );
}
