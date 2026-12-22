import { StatStrip } from "@/components/ui";
import { formatCurrency, formatPercent } from "@/lib/format";
import type { LeadStats } from "@/lib/leads/queries";

/** All-time lead figures of one client. */
export function StatTiles({ stats }: { stats: LeadStats | undefined }) {
  const s = stats ?? { total: 0, newCount: 0, thisMonth: 0, contacted: 0, won: 0, wonValue: 0 };
  return (
    <StatStrip
      stats={[
        {
          label: "Neue Leads",
          value: String(s.newCount),
          hint: "noch nicht bearbeitet",
          highlight: s.newCount > 0,
        },
        { label: "Diesen Monat", value: String(s.thisMonth), hint: "eingegangen" },
        { label: "Kontaktiert", value: formatPercent(s.contacted, s.total), hint: "aller Leads" },
        { label: "Aufträge", value: String(s.won), hint: "gewonnen" },
        { label: "Auftragswert", value: formatCurrency(s.wonValue), hint: "gesamt, netto" },
      ]}
    />
  );
}
