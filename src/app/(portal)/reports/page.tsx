import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { formatCurrency, formatPercent } from "@/lib/format";
import { listClients } from "@/lib/leads/queries";
import { formatDuration } from "@/lib/reports/format";
import { combineReports, EMPTY_REPORT, getMonthly, getReport, type ReportRow } from "@/lib/reports/queries";
import { parseReportPeriod, REPORT_PERIODS, reportRange } from "@/lib/reports/range";
import { MonthlyChart } from "./monthly-chart";

export const metadata = { title: "Auswertung · Adovation Kundenportal" };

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

  const select =
    "rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-accent focus:ring-4 focus:ring-accent/20";

  const tiles: { label: string; value: string; hint?: string }[] = [
    { label: "Leads", value: String(total.total) },
    {
      label: "Kontaktiert",
      value: formatPercent(total.contacted, total.total),
      hint: `${total.contacted} von ${total.total}`,
    },
    { label: "Termine", value: String(total.appointments) },
    {
      label: "Aufträge",
      value: String(total.won),
      hint: `${formatPercent(total.won, total.total)} der Leads`,
    },
    { label: "Auftragswert", value: formatCurrency(total.wonValue) },
    {
      label: "Erste Reaktion",
      value: formatDuration(total.avgFirstResponseMinutes),
      hint: "im Schnitt bis zum ersten Statuswechsel",
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Auswertung</h1>
        <p className="text-muted mt-1 text-sm">
          {!admin && session.clientName ? `${session.clientName} · ` : ""}
          Leads, die im gewählten Zeitraum eingegangen sind. Test-Leads zählen nicht mit.
        </p>
      </div>

      <form className="flex flex-wrap gap-2">
        <select name="period" defaultValue={period} aria-label="Zeitraum" className={select}>
          {REPORT_PERIODS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        {admin && (
          <select name="client" defaultValue={clientFilter ?? ""} aria-label="Kunde" className={select}>
            <option value="">Alle Kunden</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <button type="submit" className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white">
          Anzeigen
        </button>
      </form>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-2xl bg-zinc-50 px-4 py-3">
            <dt className="text-muted text-xs font-medium">{t.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{t.value}</dd>
            {t.hint && <dd className="text-muted mt-0.5 text-xs">{t.hint}</dd>}
          </div>
        ))}
      </dl>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Leads pro Monat</h2>
        <MonthlyChart months={monthly} />
      </section>

      {admin && !clientFilter && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Nach Kunde · {periodLabel}</h2>
          <ClientTable clients={clients} byClient={byClient} period={period} />
        </section>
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
    <div className="overflow-x-auto rounded-2xl border border-zinc-100">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="text-muted bg-zinc-50 text-left text-xs">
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
        <tbody className="divide-y divide-zinc-100">
          {clients.map((c) => {
            const r = byClient.get(c.id) ?? EMPTY_REPORT;
            return (
              <tr key={c.id} className="hover:bg-zinc-50">
                <td className="px-4 py-3">
                  <Link
                    href={`/reports?period=${period}&client=${c.id}`}
                    className="font-medium hover:underline"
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
