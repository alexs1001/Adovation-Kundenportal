import Link from "next/link";
import { StatTiles } from "@/components/stat-tiles";
import { StatusBadge } from "@/components/status-badge";
import { requireSession } from "@/lib/auth";
import { formatRelative } from "@/lib/format";
import { LEAD_STATUSES, STATUS_LABELS } from "@/lib/leads/constants";
import {
  getLeadStats,
  listClients,
  listLeads,
  PAGE_SIZE,
  parseLeadFilters,
  type LeadFilters,
} from "@/lib/leads/queries";

export const metadata = { title: "Leads · Adovation Kundenportal" };

const PERIODS: { value: LeadFilters["period"]; label: string }[] = [
  { value: "all", label: "Gesamter Zeitraum" },
  { value: "7", label: "Letzte 7 Tage" },
  { value: "30", label: "Letzte 30 Tage" },
  { value: "month", label: "Dieser Monat" },
];

function filterParams(filters: LeadFilters) {
  const p = new URLSearchParams();
  if (filters.status !== "open") p.set("status", filters.status);
  if (filters.period !== "all") p.set("period", filters.period);
  if (filters.q) p.set("q", filters.q);
  if (filters.clientId) p.set("client", filters.clientId);
  if (filters.showTests) p.set("tests", "1");
  return p;
}

function pageHref(filters: LeadFilters, page: number) {
  const p = filterParams(filters);
  if (page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `/leads?${s}` : "/leads";
}

function exportHref(filters: LeadFilters) {
  const s = filterParams(filters).toString();
  return s ? `/leads/export?${s}` : "/leads/export";
}

export default async function LeadsPage({ searchParams }: PageProps<"/leads">) {
  const session = await requireSession();
  const admin = session.profile.role === "admin";
  const filters = parseLeadFilters(await searchParams);

  const [{ leads, total }, stats, clients] = await Promise.all([
    listLeads(filters, { admin }),
    getLeadStats(admin ? filters.clientId : session.profile.client_id),
    admin ? listClients() : Promise.resolve([]),
  ]);
  const clientNames = new Map(clients.map((c) => [c.id, c.name]));

  // Clients see their own numbers; admins the sum over all (or the filtered) clients.
  const combined = stats.reduce(
    (acc, s) => ({
      ...acc,
      total: acc.total + s.total,
      newCount: acc.newCount + s.newCount,
      thisMonth: acc.thisMonth + s.thisMonth,
      contacted: acc.contacted + s.contacted,
      won: acc.won + s.won,
      wonValue: acc.wonValue + s.wonValue,
    }),
    { clientId: "", total: 0, newCount: 0, thisMonth: 0, contacted: 0, won: 0, wonValue: 0 },
  );

  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const select =
    "rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-accent focus:ring-4 focus:ring-accent/20";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Leads</h1>
        {!admin && session.clientName && <p className="text-muted mt-1 text-sm">{session.clientName}</p>}
      </div>

      <StatTiles stats={combined} showValue={admin} />

      <form className="flex flex-wrap gap-2" role="search">
        <input
          type="search"
          name="q"
          defaultValue={filters.q}
          placeholder="Name, Telefon, PLZ"
          aria-label="Suche"
          className={`${select} min-w-0 flex-1 basis-full sm:basis-48`}
        />
        <select name="status" defaultValue={filters.status} aria-label="Status" className={select}>
          <option value="open">Offene</option>
          <option value="all">Alle Status</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <select name="period" defaultValue={filters.period} aria-label="Zeitraum" className={select}>
          {PERIODS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        {admin && (
          <>
            <select name="client" defaultValue={filters.clientId ?? ""} aria-label="Kunde" className={select}>
              <option value="">Alle Kunden</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 px-1 text-sm">
              <input type="checkbox" name="tests" value="1" defaultChecked={filters.showTests} />
              Test-Leads zeigen
            </label>
          </>
        )}
        <button type="submit" className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white">
          Filtern
        </button>
        {total > 0 && (
          <a
            href={exportHref(filters)}
            download
            className="rounded-xl border border-zinc-200 px-4 py-2 text-sm font-medium hover:bg-zinc-50"
          >
            Als CSV herunterladen
          </a>
        )}
      </form>

      {leads.length === 0 ? (
        <p className="text-muted rounded-2xl bg-zinc-50 p-8 text-center text-sm">
          Keine Leads für diese Auswahl.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-100">
          {leads.map((lead) => {
            const problem =
              lead.fields && typeof lead.fields === "object" && !Array.isArray(lead.fields)
                ? (lead.fields as Record<string, unknown>).problem
                : undefined;
            return (
              <li key={lead.id}>
                <Link
                  href={`/leads/${lead.id}`}
                  className={`flex items-center gap-3 px-4 py-3.5 transition hover:bg-zinc-50 ${
                    lead.status === "new" ? "bg-sky-50/40" : ""
                  }`}
                >
                  {lead.status === "new" && (
                    <span className="bg-accent size-2 shrink-0 rounded-full" aria-label="Neu" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className={`truncate ${lead.status === "new" ? "font-semibold" : "font-medium"}`}>
                      {lead.name || lead.phone || "Ohne Namen"}
                      {lead.is_test && <span className="text-muted ml-2 text-xs font-normal">(Test)</span>}
                    </p>
                    <p className="text-muted truncate text-sm">
                      {[
                        lead.postal_code,
                        typeof problem === "string" ? problem : null,
                        admin ? clientNames.get(lead.client_id) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "–"}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <StatusBadge status={lead.status} />
                    <span className="text-muted text-xs">{formatRelative(lead.created_at)}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {lastPage > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label="Seiten">
          {filters.page > 1 ? (
            <Link
              href={pageHref(filters, filters.page - 1)}
              className="rounded-lg px-3 py-1.5 hover:bg-zinc-100"
            >
              ← Neuere
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted">
            Seite {filters.page} von {lastPage}
          </span>
          {filters.page < lastPage ? (
            <Link
              href={pageHref(filters, filters.page + 1)}
              className="rounded-lg px-3 py-1.5 hover:bg-zinc-100"
            >
              Ältere →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
