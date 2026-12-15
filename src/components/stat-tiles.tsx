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
    { label: "Neue Leads", value: String(s.newCount) },
    { label: "Diesen Monat", value: String(s.thisMonth) },
    { label: "Kontaktiert", value: formatPercent(s.contacted, s.total) },
    { label: "Aufträge", value: String(s.won) },
    ...(showValue ? [{ label: "Auftragswert", value: formatCurrency(s.wonValue) }] : []),
  ];
  return (
    <dl className={`grid grid-cols-2 gap-3 ${showValue ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
      {tiles.map((t) => (
        <div key={t.label} className="rounded-2xl bg-zinc-50 px-4 py-3">
          <dt className="text-muted text-xs font-medium">{t.label}</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{t.value}</dd>
        </div>
      ))}
    </dl>
  );
}
