import { pageTitle } from "@/lib/brand";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { HeroFigures, PipelineHero } from "@/components/pipeline-hero";
import { Avatar, Card, EmptyState, Page, PageHeader, primaryButton, surface } from "@/components/ui";
import { listPortalUsers } from "@/lib/admin-queries";
import { requireAdmin } from "@/lib/auth";
import { formatCurrency, formatPercent } from "@/lib/format";
import { getLeadStats } from "@/lib/leads/queries";
import { mailConfigOrNull } from "@/lib/mail/config";
import { combineReports, getMonthly, getReport } from "@/lib/reports/queries";
import { createClient } from "@/lib/supabase/server";
import { MonthlyChart } from "../reports/monthly-chart";
import { InviteForm } from "./invite-form";
import { SitesOverview } from "./sites-overview";
import { TestMailForm } from "./test-mail-form";
import { UsersList } from "./users-list";

export const metadata = { title: pageTitle("Kunden") };

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const { kunde, zugang } = await searchParams;
  const session = await requireAdmin();
  const supabase = await createClient();
  const [{ data: clients }, stats, admins, report, monthly] = await Promise.all([
    supabase.from("clients").select("id, name, slug, active").order("name"),
    getLeadStats(null),
    listPortalUsers({ role: "admin" }),
    getReport(null, null, null),
    getMonthly(null, 12),
  ]);
  const total = combineReports(report);
  const newCount = stats.reduce((sum, s) => sum + s.newCount, 0);
  const thisMonth = stats.reduce((sum, s) => sum + s.thisMonth, 0);
  const byClient = new Map(stats.map((s) => [s.clientId, s]));
  const mail = mailConfigOrNull();

  return (
    <Page>
      <PageHeader
        title="Kunden"
        subtitle="Alle Kunden mit ihren Leads und Aufträgen auf einen Blick."
        actions={
          <Link href="/admin/clients/new" data-tour="new-client" className={primaryButton}>
            <Icon name="plus" className="size-4" /> Neuer Kunde
          </Link>
        }
      />

      {kunde === "geloescht" && (
        <p role="status" className="bg-ok-soft text-ok rounded-xl px-4 py-3 text-sm">
          Der Kunde wurde mit allen Leads, Zugängen und Verbindungen gelöscht.
        </p>
      )}

      <PipelineHero
        eyebrow="Auftragswert aller Kunden, gesamt"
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
              { label: "Neu, noch offen", value: String(newCount) },
              { label: "Leads diesen Monat", value: String(thisMonth) },
              { label: "Aktive Kunden", value: String((clients ?? []).filter((c) => c.active).length) },
            ]}
          />
        }
      />

      {(clients ?? []).length === 0 ? (
        <EmptyState title="Noch keine Kunden angelegt" tourId="client-list">
          Legen Sie oben über „Neuer Kunde“ den ersten Kunden an.
        </EmptyState>
      ) : (
        <section
          aria-label="Kundenliste"
          data-tour="client-list"
          data-intro="drag"
          className={`${surface} overflow-hidden`}
        >
          <div
            className={`${COLUMNS} text-muted border-line hidden border-b px-6 py-3 text-xs font-medium lg:grid`}
          >
            <span>Kunde</span>
            <span className="text-right">Leads</span>
            <span className="text-right">Neu</span>
            <span>Kontaktiert</span>
            <span className="text-right">Aufträge</span>
            <span className="text-right">Auftragswert</span>
            <span />
          </div>
          <ul className="divide-line divide-y">
            {(clients ?? []).map((c) => {
              const s = byClient.get(c.id);
              const contacted = s && s.total > 0 ? s.contacted / s.total : 0;
              return (
                <li
                  key={c.id}
                  className={`${COLUMNS} hover:bg-subtle group relative grid items-center px-4 py-4 transition sm:px-6`}
                >
                  <div className="flex min-w-0 items-center gap-3 max-lg:col-span-full">
                    <Avatar name={c.name} />
                    <div className="min-w-0">
                      <Link
                        href={`/admin/clients/${c.id}`}
                        className="block truncate text-[15px] font-semibold tracking-[-0.01em] after:absolute after:inset-0"
                      >
                        {c.name}
                      </Link>
                      <p className={`mt-0.5 text-xs ${c.active ? "text-ok" : "text-muted"}`}>
                        {c.active ? "Aktiv" : "Pausiert"}
                      </p>
                    </div>
                  </div>
                  <Cell label="Leads">{s?.total ?? 0}</Cell>
                  <Cell label="Neu">
                    {s?.newCount ? (
                      <span className="text-accent-text font-semibold">{s.newCount}</span>
                    ) : (
                      <span className="text-muted">0</span>
                    )}
                  </Cell>
                  <Cell label="Kontaktiert" align="left">
                    <span className="flex items-center gap-2.5">
                      <span aria-hidden className="bg-line hidden h-1.5 flex-1 rounded-full lg:block">
                        <span
                          className="bg-ink block h-full rounded-full"
                          style={{ width: `${contacted * 100}%` }}
                        />
                      </span>
                      <span className="lg:w-10 lg:text-right">
                        {formatPercent(s?.contacted ?? 0, s?.total ?? 0)}
                      </span>
                    </span>
                  </Cell>
                  <Cell label="Aufträge">{s?.won ?? 0}</Cell>
                  <Cell label="Auftragswert">{formatCurrency(s?.wonValue ?? 0)}</Cell>
                  <Icon
                    name="chevron"
                    className="text-muted hidden size-4 justify-self-end transition group-hover:translate-x-0.5 lg:block"
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Card title="Leads pro Monat" description="Alle Kunden zusammen, die letzten 12 Monate.">
        <MonthlyChart months={monthly} />
      </Card>

      <SitesOverview />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card
          title="Team Adovation"
          description="Diese Personen sind Admins: Sie sehen alle Kunden und Leads und können Kunden verwalten."
        >
          <div className="space-y-4">
            <UsersList users={admins} back="/admin" currentUserId={session.userId} notice={zugang} />
            <InviteForm clientId={null} role="admin" />
          </div>
        </Card>

        <Card
          title="E-Mail-Versand"
          description="Über diesen Weg bekommen Kunden die Nachricht über neue Leads und Erinnerungen."
        >
          {mail ? (
            <div className="space-y-4">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted text-xs">Absender</dt>
                  <dd className="font-medium break-all">{mail.MAIL_FROM}</dd>
                </div>
                <div>
                  <dt className="text-muted text-xs">Kopie aller Lead-Mails an</dt>
                  <dd className="font-medium break-all">{mail.ADMIN_BCC_EMAIL}</dd>
                </div>
              </dl>
              <TestMailForm email={session.email} />
            </div>
          ) : (
            <p className="bg-warn-soft text-warn rounded-xl px-4 py-3 text-sm">
              Noch nicht eingerichtet: Neue Leads werden gespeichert, aber niemand bekommt eine E-Mail. Es
              fehlen die Einstellungen <code>RESEND_API_KEY</code> und <code>ADMIN_BCC_EMAIL</code> in Vercel.
            </p>
          )}
        </Card>
      </div>
    </Page>
  );
}

const COLUMNS =
  "grid-cols-3 gap-x-4 gap-y-3 lg:grid-cols-[minmax(0,1.6fr)_4rem_3.5rem_minmax(8rem,1fr)_5rem_8rem_1.25rem] lg:gap-x-6";

/** Figure of a client: table cell on wide screens, labelled value on phones. */
function Cell({
  label,
  align = "right",
  children,
}: {
  label: string;
  align?: "left" | "right";
  children: ReactNode;
}) {
  return (
    <div className={`text-sm font-medium tabular-nums ${align === "right" ? "lg:text-right" : ""}`}>
      <span className="text-muted mb-0.5 block text-xs font-normal lg:sr-only">{label}</span>
      {children}
    </div>
  );
}
