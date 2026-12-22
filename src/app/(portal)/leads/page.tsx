import { pageTitle } from "@/lib/brand";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { HeroFigures, PipelineHero } from "@/components/pipeline-hero";
import { StatusBadge } from "@/components/status-badge";
import { Avatar, EmptyState, PageHeader, secondaryButton, surface } from "@/components/ui";
import { filtersToHref } from "@/lib/leads/filter-href";
import { LeadFilters } from "./lead-filters";
import { PushHint } from "./push-hint";
import { requireSession } from "@/lib/auth";
import { formatCurrency, formatRelative, telHref } from "@/lib/format";
import { pushKeysOrNull } from "@/lib/push/config";
import { listPushDevices } from "@/lib/push/devices";
import { getLeadStats, listClients, listLeads, PAGE_SIZE, parseLeadFilters } from "@/lib/leads/queries";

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
  const scope = admin
    ? filters.clientId
      ? (clientNames.get(filters.clientId) ?? "")
      : "Alle Kunden"
    : (session.clientName ?? "Anfragen über Ihre Landingpage");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads"
        subtitle={scope}
        actions={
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
        }
      />

      {pushDevices && !pushDevices.some((d) => d.current) && <PushHint />}

      <PipelineHero
        compactOnPhones
        eyebrow="Das ist zu tun"
        headline={
          combined.newCount === 0
            ? "Alles bearbeitet."
            : combined.newCount === 1
              ? "1 neuer Lead wartet auf Sie."
              : `${combined.newCount} neue Leads warten auf Sie.`
        }
        stages={[
          { label: "Eingegangen", count: combined.total },
          { label: "Kontaktiert", count: combined.contacted },
          { label: "Auftrag", count: combined.won },
        ]}
        footer={
          <HeroFigures
            items={[
              { label: "Leads diesen Monat", value: String(combined.thisMonth) },
              { label: "Aufträge gesamt", value: String(combined.won) },
              ...(admin ? [{ label: "Auftragswert", value: formatCurrency(combined.wonValue) }] : []),
            ]}
          />
        }
      >
        {combined.newCount === 0
          ? "Gerade ist kein Lead offen. Neue Anfragen erscheinen hier automatisch."
          : "Rufen Sie an und halten Sie danach den Stand mit einem Tipp fest."}
      </PipelineHero>

      <LeadFilters
        key={filterKey.replace(/([?&])q=[^&]*/, "$1")}
        initial={filters}
        admin={admin}
        clients={clients}
      />

      {leads.length === 0 ? (
        <EmptyState title="Keine Leads gefunden">
          {filters.status === "open" && !filters.q
            ? "Gerade ist nichts offen. Neue Leads erscheinen hier automatisch."
            : "Für diese Auswahl gibt es keine Leads. Ändern Sie die Filter oben."}
        </EmptyState>
      ) : (
        <section aria-label="Ergebnisse" className={`${surface} overflow-hidden`}>
          <div
            className={`${columns(admin)} text-muted border-line hidden border-b px-5 py-3 text-xs font-medium md:grid`}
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
              const problem =
                lead.fields && typeof lead.fields === "object" && !Array.isArray(lead.fields)
                  ? (lead.fields as Record<string, unknown>).problem
                  : undefined;
              const isNew = lead.status === "new";
              const title = lead.name || lead.phone || "Ohne Namen";
              return (
                <li
                  key={lead.id}
                  className={`${columns(admin)} hover:bg-subtle relative grid items-center px-4 py-3.5 transition md:px-5`}
                >
                  {isNew && <span aria-hidden className="bg-accent absolute inset-y-0 left-0 w-[3px]" />}
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="hidden sm:inline-flex">
                      <Avatar name={title} />
                    </span>
                    <div className="min-w-0">
                      <Link
                        href={`/leads/${lead.id}`}
                        className={`block truncate text-[15px] after:absolute after:inset-0 ${
                          isNew ? "font-semibold" : "font-medium"
                        }`}
                      >
                        {title}
                        {lead.is_test && <span className="text-muted ml-2 text-xs font-normal">(Test)</span>}
                      </Link>
                      <p className="text-muted truncate text-[13px]">{lead.postal_code || "Ohne PLZ"}</p>
                    </div>
                  </div>
                  <p className="text-muted md:text-ink truncate text-[13px] max-md:order-3 max-md:col-start-1 md:text-sm">
                    {typeof problem === "string" && problem ? problem : "–"}
                  </p>
                  {admin && (
                    <p className="text-muted truncate text-[13px] max-md:order-4 max-md:col-start-1">
                      {clientNames.get(lead.client_id)}
                    </p>
                  )}
                  <div className="max-md:order-2 max-md:justify-self-end">
                    <StatusBadge status={lead.status} />
                  </div>
                  <p className="text-muted text-[13px] max-md:order-5 max-md:col-start-1 max-md:text-xs">
                    {formatRelative(lead.created_at)}
                  </p>
                  <div className="justify-self-end max-md:col-start-2 max-md:row-span-2 max-md:row-start-2">
                    {lead.phone && (
                      <a
                        href={telHref(lead.phone)}
                        aria-label={`${title} anrufen`}
                        title={lead.phone}
                        className={`relative z-10 inline-flex size-10 items-center justify-center rounded-lg transition ${
                          isNew
                            ? "bg-accent hover:bg-accent-strong text-white"
                            : "border-line text-muted hover:border-line-strong hover:text-ink bg-surface border"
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
    </div>
  );
}

/** Table-like row on wide screens; on phones name and status share the first line. */
const columns = (admin: boolean) =>
  `grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 ${
    admin
      ? "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_7rem_6rem_2.5rem]"
      : "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_7rem_6rem_2.5rem]"
  }`;
