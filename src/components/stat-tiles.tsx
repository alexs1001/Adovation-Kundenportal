import { formatCurrency, formatPercent } from "@/lib/format";
import type { LeadStats } from "@/lib/leads/queries";

export function StatTiles({
  stats,
  showValue = false,
}: {
  stats: LeadStats | undefined;
  showValue?: boolean;
}) {
  const s = stats ?? { total: 0, newCount: 0, thisMonth: 0, contacted: 0, won: 0, wonValue: 0 };
  const tiles = [
    {
      label: "Neue Leads",
      value: String(s.newCount),
      hint: "noch nicht bearbeitet",
      highlight: s.newCount > 0,
    },
    { label: "Diesen Monat", value: String(s.thisMonth), hint: "eingegangen" },
    { label: "Kontaktiert", value: formatPercent(s.contacted, s.total), hint: "aller Leads" },
    { label: "Aufträge", value: String(s.won), hint: "gewonnen" },
    ...(showValue
      ? [{ label: "Auftragswert", value: formatCurrency(s.wonValue), hint: "gesamt, netto" }]
      : []),
  ];
  return (
    <dl className={`grid grid-cols-2 gap-3 ${showValue ? "lg:grid-cols-5" : "sm:grid-cols-4"}`}>
      {tiles.map((t, i) => (
        <div
          key={t.label}
          className={`rounded-2xl px-4 py-3.5 ${
            "highlight" in t && t.highlight ? "bg-accent/10" : "bg-white"
          } ${showValue && i === tiles.length - 1 ? "col-span-2 lg:col-span-1" : ""}`}
        >
          <dt className="text-xs font-medium text-zinc-600">{t.label}</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{t.value}</dd>
          <dd className="text-muted text-xs">{t.hint}</dd>
        </div>
      ))}
    </dl>
  );
}
