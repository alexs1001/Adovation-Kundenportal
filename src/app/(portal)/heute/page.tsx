import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState, Page, PageHeader, surface } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { pageTitle } from "@/lib/brand";
import { formatRelative, telHref } from "@/lib/format";
import { describeDue, formatDayLong } from "@/lib/leads/follow-up";
import { leadProblem, listClients } from "@/lib/leads/queries";
import { getTodayLeads, type TodayLead } from "@/lib/leads/today";
import { RowActions } from "./row-actions";

export const metadata = { title: pageTitle("Heute zu tun") };

export default async function TodayPage() {
  const session = await requireSession();
  const admin = session.profile.role === "admin";
  const [{ today, overdue, dueToday, fresh, upcoming }, clients] = await Promise.all([
    getTodayLeads(),
    admin ? listClients() : Promise.resolve([]),
  ]);
  const clientNames = new Map(clients.map((c) => [c.id, c.name]));
  const total = overdue.total + dueToday.total + fresh.total;

  const rows = (leads: TodayLead[], actions = true) =>
    leads.map((lead) => (
      <TodayRow
        key={lead.id}
        lead={lead}
        today={today}
        clientName={clientNames.get(lead.client_id)}
        actions={actions}
      />
    ));

  return (
    <Page>
      <PageHeader
        title="Heute zu tun"
        subtitle={`${formatDayLong(today)} · ${
          total === 0
            ? "Alles erledigt"
            : total === 1
              ? "Ein Lead wartet auf Ihren Anruf"
              : `${total} Leads warten auf Ihren Anruf`
        }`}
      />

      <div data-tour="today" className="space-y-6">
        {total === 0 && (
          <EmptyState title="Heute ist nichts offen" icon="check">
            Neue Leads erscheinen hier von selbst. Tragen Sie bei einem Lead unter „Wann geht es weiter?“
            einen Tag ein, steht er an diesem Tag wieder hier.
          </EmptyState>
        )}

        <Section title="Überfällig" total={overdue.total} shown={overdue.leads.length} urgent>
          {rows(overdue.leads)}
        </Section>
        <Section title="Heute dran" total={dueToday.total} shown={dueToday.leads.length}>
          {rows(dueToday.leads)}
        </Section>
        <Section title="Neue Leads" total={fresh.total} shown={fresh.leads.length}>
          {rows(fresh.leads)}
        </Section>

        {upcoming.total > 0 && (
          <details>
            <summary className="text-muted hover:text-ink inline-flex items-center text-sm font-medium">
              Später dran ({upcoming.total})
            </summary>
            <ul className={`${surface} divide-line mt-3 divide-y overflow-hidden`}>
              {rows(upcoming.leads, false)}
            </ul>
            <More total={upcoming.total} shown={upcoming.leads.length} />
          </details>
        )}
      </div>
    </Page>
  );
}

function More({ total, shown }: { total: number; shown: number }) {
  if (total <= shown) return null;
  return <p className="text-muted mt-2 text-sm">Angezeigt werden die ersten {shown}.</p>;
}

function Section({
  title,
  total,
  shown,
  urgent = false,
  children,
}: {
  title: string;
  total: number;
  shown: number;
  urgent?: boolean;
  children: ReactNode;
}) {
  if (total === 0) return null;
  return (
    <section aria-label={title}>
      <h2 className="mb-3 flex items-baseline gap-2 text-[15px] font-semibold tracking-[-0.01em]">
        <span className={urgent ? "text-bad" : ""}>{title}</span>
        <span className="text-muted text-sm font-normal tabular-nums">{total}</span>
      </h2>
      <ul className={`${surface} divide-line divide-y overflow-hidden`}>{children}</ul>
      <More total={total} shown={shown} />
    </section>
  );
}

function TodayRow({
  lead,
  today,
  clientName,
  actions,
}: {
  lead: TodayLead;
  today: string;
  clientName: string | undefined;
  actions: boolean;
}) {
  const title = lead.name || lead.phone || lead.email || "Ohne Namen";
  const contact = lead.phone
    ? { href: telHref(lead.phone), icon: "phone" as const, label: `${title} anrufen` }
    : lead.email
      ? { href: `mailto:${lead.email}`, icon: "mail" as const, label: `E-Mail an ${title}` }
      : null;

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Link
            href={`/leads/${lead.id}`}
            className="min-w-0 truncate text-[15px] font-medium hover:underline"
          >
            {title}
          </Link>
          <StatusBadge status={lead.status} />
        </div>
        {/* What to do comes first; without a note, what the lead asked for. */}
        <p className="mt-1 text-sm break-words">
          {lead.follow_up_note ?? leadProblem(lead.fields) ?? "Erster Anruf"}
        </p>
        <p className="text-muted mt-0.5 text-[13px]">
          {lead.follow_up_on ? (
            <span className={lead.follow_up_on < today ? "text-bad" : ""}>
              {describeDue(lead.follow_up_on, today)}
            </span>
          ) : (
            `Eingang ${formatRelative(lead.created_at)}`
          )}
          {lead.postal_code && ` · ${lead.postal_code}`}
          {clientName && ` · ${clientName}`}
        </p>
      </div>
      {contact && (
        <a
          href={contact.href}
          aria-label={contact.label}
          className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition active:scale-95 sm:order-last ${
            actions
              ? "bg-accent hover:bg-accent-strong text-white"
              : "border-line-strong text-muted hover:text-ink bg-surface border"
          }`}
        >
          <Icon name={contact.icon} className="size-4" /> {lead.phone ? "Anrufen" : "E-Mail"}
        </a>
      )}
      {actions && (
        <div className="w-full sm:w-auto">
          <RowActions leadId={lead.id} isNew={lead.status === "new"} note={lead.follow_up_note} />
        </div>
      )}
    </li>
  );
}
