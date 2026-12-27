import { pageTitle } from "@/lib/brand";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { PendingContent, PendingRegion } from "@/components/pending";
import { StatusBadge } from "@/components/status-badge";
import { Avatar, EmptyState, Page, PageHeader, secondaryButton, surface } from "@/components/ui";
import { filtersToHref } from "@/lib/leads/filter-href";
import { LeadFilters } from "./lead-filters";
import { PushHint } from "./push-hint";
import { ViewSwitch } from "./view-switch";
import { requireSession } from "@/lib/auth";
import { formatRelative, telHref } from "@/lib/format";
import { leadOrigin } from "@/lib/leads/origin";
import {
  getLeadStats,
  leadProblem,
  listClients,
  listLeads,
  PAGE_SIZE,
  parseLeadFilters,
} from "@/lib/leads/queries";
import { pushKeysOrNull } from "@/lib/push/config";
import { listPushDevices } from "@/lib/push/devices";

export const metadata = { title: pageTitle("Leads") };

export default async function LeadsPage({ searchParams }: PageProps<"/leads">) {
  const session = await requireSession();
  const admin = session.profile.role === "admin";
  const filters = parseLeadFilters(await searchParams);

  const [{ leads, total }, stats, clients, pushDevices] = await Promise.all([
    listLeads(filters, { admin }),
    getLeadStats(admin ? filters.clientId : session.profile.client_id),
    admin ? listClients() : Promise.resolve([]),
    pushKeysOrNull() ? listPushDevices() : Promise.resolve(null),
  ]);
  const clientNames = new Map(clients.map((c) => [c.id, c.name]));

  const newCount = stats.reduce((sum, s) => sum + s.newCount, 0);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filterKey = filtersToHref(filters);
  const scope = admin
    ? filters.clientId
      ? (clientNames.get(filters.clientId) ?? "")
      : "Alle Kunden"
    : (session.clientName ?? "Anfragen über Ihre Landingpage");

  return (
    <Page>
      <PageHeader
        title="Leads"
        subtitle={`${scope} · ${
          newCount === 0
            ? "alles bearbeitet"
            : newCount === 1
              ? "1 neuer Lead wartet"
              : `${newCount} neue Leads warten`
        }`}
        actions={
          <>
            <ViewSwitch filters={filters} view="list" />
            <a
              href={filterKey.replace(/^\/leads/, "/leads/export")}
              download
              aria-label="Als CSV herunterladen"
              className={secondaryButton}
            >
              <Icon name="download" className="size-4" />
              <span className="sm:hidden">CSV</span>
              <span className="hidden sm:inline">Als CSV herunterladen</span>
            </a>
          </>
        }
      />

      {pushDevices && !pushDevices.some((d) => d.current) && <PushHint />}

      <PendingRegion className="space-y-4">
        <LeadFilters initial={filters} admin={admin} clients={clients} />
        <PendingContent className="space-y-4">
          {leads.length === 0 ? (
            <EmptyState
              title={filters.status === "open" && !filters.q ? "Nichts offen" : "Keine Leads gefunden"}
              icon={filters.q ? "search" : "leads"}
              tourId="lead-list"
            >
              {filters.status === "open" && !filters.q
                ? "Gerade ist nichts offen. Neue Leads erscheinen hier automatisch."
                : "Für diese Auswahl gibt es keine Leads. Ändern Sie die Filter oben."}
            </EmptyState>
          ) : (
            <section aria-label="Ergebnisse" data-tour="lead-list" className={`${surface} overflow-hidden`}>
              <div
                className={`${columns(admin)} text-muted border-line hidden border-b px-5 py-2.5 text-xs font-medium md:grid`}
              >
                <span>{total === 1 ? "1 Lead" : `${total} Leads`}</span>
                <span>Anliegen</span>
                {admin && <span>Kunde</span>}
                <span>Stand</span>
                <span>Eingang</span>
                <span />
              </div>
              <ul className="divide-line divide-y">
                {leads.map((lead) => {
                  const problem = leadProblem(lead.fields);
                  const origin = leadOrigin(lead);
                  const isNew = lead.status === "new";
                  const title = lead.name || lead.phone || "Ohne Namen";
                  return (
                    <li
                      key={lead.id}
                      className={`${columns(admin)} hover:bg-subtle active:bg-press relative grid items-center px-4 py-3 transition-colors md:px-5`}
                    >
                      {isNew && (
                        <span
                          aria-hidden
                          className="bg-accent absolute inset-y-2 left-0 w-[3px] rounded-r-full"
                        />
                      )}
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="hidden sm:inline-flex">
                          <Avatar name={title} />
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={`/leads/${lead.id}`}
                            className={`block truncate text-[15px] leading-6 after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 md:text-sm ${
                              isNew ? "font-semibold" : "font-medium"
                            }`}
                          >
                            {title}
                            {lead.is_test && (
                              <span className="text-muted ml-2 text-xs font-normal">(Test)</span>
                            )}
                          </Link>
                          <p className="text-muted truncate text-[13px]">
                            {lead.postal_code || "Ohne PLZ"}
                            {/* On phones clients find the origin on the lead; the team compares it here. */}
                            {origin && <span className={admin ? "" : "max-md:hidden"}> · {origin.name}</span>}
                            {!admin && (
                              <span className="md:hidden"> · {formatRelative(lead.created_at)}</span>
                            )}
                          </p>
                        </div>
                      </div>
                      <p className="text-muted md:text-ink truncate text-[13px] max-md:order-4 max-md:col-span-2 max-md:col-start-1 md:text-sm">
                        {problem ?? "–"}
                      </p>
                      {admin && (
                        <p className="text-muted truncate text-[13px] max-md:order-5 max-md:col-span-2 max-md:col-start-1">
                          {clientNames.get(lead.client_id)}
                          <span className="md:hidden"> · {formatRelative(lead.created_at)}</span>
                        </p>
                      )}
                      <div className="max-md:order-2 max-md:justify-self-end">
                        <StatusBadge status={lead.status} />
                      </div>
                      <p className="text-muted text-[13px] max-md:hidden">
                        {formatRelative(lead.created_at)}
                      </p>
                      <div className="justify-self-end max-md:col-start-3 max-md:row-span-2 max-md:row-start-1">
                        {lead.phone && (
                          <a
                            href={telHref(lead.phone)}
                            aria-label={`${title} anrufen`}
                            title={lead.phone}
                            className={`relative z-10 inline-flex size-10 items-center justify-center rounded-lg transition active:scale-95 md:size-9 ${
                              isNew
                                ? "bg-accent hover:bg-accent-strong text-white"
                                : "border-line-strong text-muted hover:border-muted/40 hover:text-ink bg-surface border"
                            }`}
                          >
                            <Icon name="phone" className="size-[18px]" />
                          </a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {lastPage > 1 && (
            <nav className="flex items-center justify-between text-sm" aria-label="Seiten">
              {filters.page > 1 ? (
                <Link href={filtersToHref(filters, filters.page - 1)} className={secondaryButton}>
                  <Icon name="back" className="size-4" /> Neuere
                </Link>
              ) : (
                <span />
              )}
              <span className="text-muted">
                Seite {filters.page} von {lastPage}
              </span>
              {filters.page < lastPage ? (
                <Link href={filtersToHref(filters, filters.page + 1)} className={secondaryButton}>
                  Ältere <Icon name="chevron" className="size-4" />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </PendingContent>
      </PendingRegion>
    </Page>
  );
}

/** Table-like row on wide screens; on phones name and status share the first line. */
const columns = (admin: boolean) =>
  `grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 md:gap-x-4 gap-y-0.5 ${
    admin
      ? "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_7rem_6rem_2.5rem]"
      : "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_7rem_6rem_2.5rem]"
  }`;
