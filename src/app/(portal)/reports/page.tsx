import { pageTitle } from "@/lib/brand";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HeroFigures, PipelineHero } from "@/components/pipeline-hero";
import { Card, PageHeader } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { formatCurrency, formatPercent } from "@/lib/format";
import { listClients } from "@/lib/leads/queries";
import { formatDuration } from "@/lib/reports/format";
import { combineReports, EMPTY_REPORT, getMonthly, getReport, type ReportRow } from "@/lib/reports/queries";
import { parseReportPeriod, REPORT_PERIODS, reportRange } from "@/lib/reports/range";
import { MonthlyChart } from "./monthly-chart";
import { ReportFilters } from "./report-filters";

export const metadata = { title: pageTitle("Auswertung") };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const session = await requireSession();
  const admin = session.profile.role === "admin";
  // Clients only see reports if an admin switched them on for their client.
  if (!session.features.reports) redirect("/leads");
  const sp = await searchParams;
  const period = parseReportPeriod(first(sp.period));
  const requestedClient = first(sp.client) ?? "";
  const clientFilter = admin
    ? /^[0-9a-f-]{36}$/i.test(requestedClient)
      ? requestedClient
      : null
    : session.profile.client_id;

  const { from, to } = reportRange(period);
  const [rows, monthly, clients] = await Promise.all([
    getReport(clientFilter, from, to),
    getMonthly(clientFilter, 12),
    admin ? listClients() : Promise.resolve([]),
  ]);
  const total = combineReports(rows);
  const byClient = new Map(rows.map((r) => [r.clientId, r]));
  const periodLabel = REPORT_PERIODS.find((p) => p.value === period)?.label ?? "";

  const scope = clientFilter
    ? (clients.find((c) => c.id === clientFilter)?.name ?? session.clientName ?? "")
    : "Alle Kunden";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Auswertung"
        subtitle="Leads, die im gewählten Zeitraum eingegangen sind. Test-Leads zählen nicht mit."
      />

      <ReportFilters period={period} clientId={admin ? clientFilter : null} clients={clients} />

      <div data-tour="report-summary">
        <PipelineHero
          eyebrow={`${scope} · ${periodLabel}`}
          headline={formatCurrency(total.wonValue)}
          stages={[
            { label: "Eingegangen", count: total.total },
            { label: "Kontaktiert", count: total.contacted },
            { label: "Termin", count: total.appointments },
            { label: "Auftrag", count: total.won },
          ]}
          footer={
            <HeroFigures
              items={[
                { label: "Leads werden zum Auftrag", value: formatPercent(total.won, total.total) },
                { label: "Bis zur ersten Reaktion", value: formatDuration(total.avgFirstResponseMinutes) },
                {
                  label: "Wert je Auftrag",
                  value: total.won > 0 ? formatCurrency(total.wonValue / total.won) : "–",
                },
              ]}
            />
          }
        >
          Auftragswert aus {total.won === 1 ? "einem Auftrag" : `${total.won} Aufträgen`}, netto.
        </PipelineHero>
      </div>

      <Card title="Leads pro Monat" description="Die letzten 12 Monate, unabhängig vom gewählten Zeitraum.">
        <MonthlyChart months={monthly} />
      </Card>

      {admin && !clientFilter && (
        <Card title="Nach Kunde" description={periodLabel}>
          <ClientTable clients={clients} byClient={byClient} period={period} />
        </Card>
      )}
    </div>
  );
}

function ClientTable({
  clients,
  byClient,
  period,
}: {
  clients: { id: string; name: string; active: boolean }[];
  byClient: Map<string, ReportRow>;
  period: string;
}) {
  return (
    <div className="border-line -mx-5 -mb-5 overflow-x-auto border-t sm:-mx-6 sm:-mb-6">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-muted bg-subtle text-left text-xs">
          <tr>
            <th className="px-4 py-2.5 font-medium first:pl-6 last:pr-6">Kunde</th>
            <th className="px-4 py-2.5 text-right font-medium first:pl-6 last:pr-6">Leads</th>
            <th className="px-4 py-2.5 text-right font-medium first:pl-6 last:pr-6">Kontaktiert</th>
            <th className="px-4 py-2.5 text-right font-medium first:pl-6 last:pr-6">Termine</th>
            <th className="px-4 py-2.5 text-right font-medium first:pl-6 last:pr-6">Aufträge</th>
            <th className="px-4 py-2.5 text-right font-medium first:pl-6 last:pr-6">Auftragswert</th>
            <th className="px-4 py-2.5 text-right font-medium first:pl-6 last:pr-6">Erste Reaktion</th>
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
          {clients.map((c) => {
            const r = byClient.get(c.id) ?? EMPTY_REPORT;
            return (
              <tr key={c.id} className="hover:bg-subtle">
                <td className="px-4 py-3.5 first:pl-6 last:pr-6">
                  <Link
                    href={`/reports?period=${period}&client=${c.id}`}
                    className="hover:text-accent-text font-medium"
                  >
                    {c.name}
                  </Link>
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums first:pl-6 last:pr-6">{r.total}</td>
                <td className="px-4 py-3.5 text-right tabular-nums first:pl-6 last:pr-6">
                  {formatPercent(r.contacted, r.total)}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums first:pl-6 last:pr-6">{r.appointments}</td>
                <td className="px-4 py-3.5 text-right tabular-nums first:pl-6 last:pr-6">{r.won}</td>
                <td className="px-4 py-3.5 text-right tabular-nums first:pl-6 last:pr-6">
                  {formatCurrency(r.wonValue)}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums first:pl-6 last:pr-6">
                  {formatDuration(r.avgFirstResponseMinutes)}
                </td>
              </tr>
            );
          })}
          {clients.length === 0 && (
            <tr>
              <td colSpan={7} className="text-muted px-4 py-6 text-center">
                Noch keine Kunden angelegt.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
