import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { HeroFigures } from "@/components/pipeline-hero";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState, PageHeader, surface } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { pageTitle } from "@/lib/brand";
import { formatRelative, telHref } from "@/lib/format";
import { describeDue, formatDayLong } from "@/lib/leads/follow-up";
import { listClients } from "@/lib/leads/queries";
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
    <div className="space-y-6">
      <PageHeader title="Heute zu tun" subtitle={formatDayLong(today)} />

      <section
        aria-label="Überblick"
        className="bg-panel dark:border-line rounded-2xl p-5 text-white sm:p-8 dark:border"
      >
        <p className="text-[2rem] leading-[1.1] font-semibold tracking-[-0.035em] text-balance sm:text-[2.75rem]">
          {total === 0
            ? "Alles erledigt."
            : total === 1
              ? "1 Lead wartet auf Ihren Anruf."
              : `${total} Leads warten auf Ihren Anruf.`}
        </p>
        <p className="text-panel-muted mt-3 max-w-md text-sm leading-6">
          {total === 0
            ? "Neue Anfragen und fällige Wiedervorlagen erscheinen hier automatisch."
            : "Rufen Sie von oben nach unten an. Niemanden erreicht? Dann „Morgen wieder“ antippen."}
        </p>
        {total > 0 && (
          <div className="pt-6 max-sm:hidden">
            <HeroFigures
              items={[
                { label: "Überfällig", value: String(overdue.total) },
                { label: "Heute dran", value: String(dueToday.total) },
                { label: "Neue Leads", value: String(fresh.total) },
              ]}
            />
          </div>
        )}
      </section>

      {total === 0 && (
        <EmptyState title="Heute ist nichts offen">
          Tragen Sie bei einem Lead unter „Wann geht es weiter?“ ein Datum ein. An dem Tag steht er dann hier.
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
        <details className="group">
          <summary className="text-muted hover:text-ink inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
            <Icon name="chevron" className="size-4 transition group-open:rotate-90" />
            Später dran ({upcoming.total})
          </summary>
          <ul className={`${surface} divide-line mt-3 divide-y overflow-hidden`}>
            {rows(upcoming.leads, false)}
          </ul>
          <More total={upcoming.total} shown={upcoming.leads.length} />
        </details>
      )}
    </div>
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
      <h2 className="mb-3 flex items-baseline gap-2 text-base font-semibold tracking-[-0.01em]">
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
  const fields =
    lead.fields && typeof lead.fields === "object" && !Array.isArray(lead.fields) ? lead.fields : {};
  const problem = typeof fields.problem === "string" ? fields.problem : null;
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
            className="hover:text-accent-text min-w-0 truncate text-[15px] font-semibold"
          >
            {title}
          </Link>
          <StatusBadge status={lead.status} />
        </div>
        {/* What to do comes first; without a note, what the lead asked for. */}
        <p className="mt-1 text-sm break-words">{lead.follow_up_note ?? problem ?? "Erster Anruf"}</p>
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
          className={`inline-flex size-11 shrink-0 items-center justify-center rounded-lg transition sm:order-last ${
            actions
              ? "bg-accent hover:bg-accent-strong text-white"
              : "border-line text-muted hover:border-line-strong hover:text-ink border"
          }`}
        >
          <Icon name={contact.icon} />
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
