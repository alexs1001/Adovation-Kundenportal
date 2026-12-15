import Link from "next/link";
import { StatTiles } from "@/components/stat-tiles";
import { StatusBadge } from "@/components/status-badge";
import { filtersToHref } from "@/lib/leads/filter-href";
import { LeadFilters } from "./lead-filters";
import { requireSession } from "@/lib/auth";
import { formatRelative } from "@/lib/format";
import { getLeadStats, listClients, listLeads, PAGE_SIZE, parseLeadFilters } from "@/lib/leads/queries";

export const metadata = { title: "Leads · Adovation Kundenportal" };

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
  const filterKey = filtersToHref(filters);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Leads</h1>
        <p className="text-muted mt-1 text-sm">
          {!admin && session.clientName
            ? session.clientName
            : admin && filters.clientId
              ? clientNames.get(filters.clientId)
              : admin
                ? "Alle Kunden"
                : "Anfragen über Ihre Landingpage"}
        </p>
      </div>

      <StatTiles stats={combined} showValue={admin} />

      <LeadFilters
        key={filterKey.replace(/([?&])q=[^&]*/, "$1")}
        initial={filters}
        admin={admin}
        clients={clients}
      />

      {leads.length === 0 ? (
        <div className="rounded-3xl bg-white p-10 text-center">
          <p className="font-medium">Keine Leads gefunden</p>
          <p className="text-muted mt-1 text-sm">
            {filters.status === "open" && !filters.q
              ? "Gerade ist nichts offen. Neue Leads erscheinen hier automatisch."
              : "Für diese Auswahl gibt es keine Leads. Ändern Sie die Filter oben."}
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3 px-1">
            <p className="text-muted text-xs">{total === 1 ? "1 Lead" : `${total} Leads`}</p>
            <a
              href={filterKey.replace(/^\/leads/, "/leads/export")}
              download
              className="text-accent text-xs font-medium hover:underline"
            >
              Als CSV herunterladen
            </a>
          </div>
          <ul className="divide-y divide-zinc-100 overflow-hidden rounded-3xl border border-zinc-200/70 bg-white">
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
                      lead.status === "new" ? "bg-accent/[0.04]" : ""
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
        </>
      )}

      {lastPage > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label="Seiten">
          {filters.page > 1 ? (
            <Link
              href={filtersToHref(filters, filters.page - 1)}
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
              href={filtersToHref(filters, filters.page + 1)}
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
