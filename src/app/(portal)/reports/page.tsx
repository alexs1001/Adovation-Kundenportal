import { pageTitle } from "@/lib/brand";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HeroFigures, PipelineHero } from "@/components/pipeline-hero";
import { PendingContent, PendingRegion } from "@/components/pending";
import { Card, Page, PageHeader } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { formatCurrency, formatPercent } from "@/lib/format";
import { listClients } from "@/lib/leads/queries";
import { formatMetric } from "@/lib/metrics";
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
  if (!session.features.reports) redirect("/dashboard");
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
    <Page>
      <PageHeader
        title="Auswertung"
        subtitle="Leads, die im gewählten Zeitraum eingegangen sind. Test-Leads zählen nicht mit."
      />

      <PendingRegion className="space-y-5">
        <ReportFilters period={period} clientId={admin ? clientFilter : null} clients={clients} />

        <PendingContent className="space-y-5">
          <div data-tour="report-summary">
            <PipelineHero
              eyebrow={`${scope} · ${periodLabel}`}
              headline={formatMetric(total.wonValue, "currency")}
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
                    {
                      label: "Bis zur ersten Reaktion",
                      value: formatDuration(total.avgFirstResponseMinutes),
                    },
                    {
                      label: "Wert je Auftrag",
                      value: total.won > 0 ? formatMetric(total.wonValue / total.won, "currency") : "–",
                    },
                  ]}
                />
              }
            >
              Auftragswert aus {total.won === 1 ? "einem Auftrag" : `${total.won} Aufträgen`}, netto.
            </PipelineHero>
          </div>

          <Card
            title="Leads pro Monat"
            description="Die letzten 12 Monate, unabhängig vom gewählten Zeitraum."
          >
            <MonthlyChart months={monthly} />
          </Card>

          {admin && !clientFilter && (
            <Card title="Nach Kunde" description={periodLabel}>
              <ClientTable clients={clients} byClient={byClient} period={period} />
            </Card>
          )}
        </PendingContent>
      </PendingRegion>
    </Page>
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
      <table className="w-full min-w-[720px] text-sm [&_:is(td,th):first-child]:pl-6 [&_:is(td,th):last-child]:pr-6">
        <thead className="text-muted text-left text-xs">
          <tr>
            <th className="px-4 py-2.5 font-medium">Kunde</th>
            <th className="px-4 py-2.5 text-right font-medium">Leads</th>
            <th className="px-4 py-2.5 text-right font-medium">Kontaktiert</th>
            <th className="px-4 py-2.5 text-right font-medium">Termine</th>
            <th className="px-4 py-2.5 text-right font-medium">Aufträge</th>
            <th className="px-4 py-2.5 text-right font-medium">Auftragswert</th>
            <th className="px-4 py-2.5 text-right font-medium">Erste Reaktion</th>
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
          {clients.map((c) => {
            const r = byClient.get(c.id) ?? EMPTY_REPORT;
            return (
              <tr key={c.id} className="hover:bg-subtle transition-colors">
                <td className="px-4 py-3">
                  <Link
                    href={`/reports?period=${period}&client=${c.id}`}
                    className="hover:text-accent-text font-medium"
                  >
                    {c.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{r.total}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatPercent(r.contacted, r.total)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{r.appointments}</td>
                <td className="px-4 py-3 text-right tabular-nums">{r.won}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(r.wonValue)}</td>
                <td className="px-4 py-3 text-right tabular-nums">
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
