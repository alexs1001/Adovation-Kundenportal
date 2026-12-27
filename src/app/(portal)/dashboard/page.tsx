import Link from "next/link";
import { cache, Suspense, type ReactNode } from "react";
import { AnimatedValue } from "@/components/animated-value";
import { FilterSelect } from "@/components/filter-select";
import { Icon, type IconName } from "@/components/icons";
import { InfoTip } from "@/components/info-tip";
import { PendingContent, PendingRegion } from "@/components/pending";
import { RangePicker } from "@/components/range-picker";
import { Sparkline } from "@/components/sparkline";
import { StatusBadge } from "@/components/status-badge";
import { Delta, EmptyState, h1Class, Page, surface, tileGrid } from "@/components/ui";
import { requireSession, type Session } from "@/lib/auth";
import { pageTitle } from "@/lib/brand";
import { METRIC_LABELS } from "@/lib/dashboard/labels";
import { dashboardMetrics, type MetricKey, type VisitArea } from "@/lib/dashboard/metrics";
import {
  loadActivity,
  loadAttention,
  loadDashboardRows,
  loadLatestLeads,
  loadWeek,
  type Activity,
} from "@/lib/dashboard/queries";
import { DASHBOARD_PERIODS, parseDashboardRange, spanText, type DashboardRange } from "@/lib/dashboard/range";
import { waitingText, weekSummary } from "@/lib/dashboard/summary";
import {
  chartMetrics,
  comparisonText,
  deltaView,
  leadsHref,
  mainMetrics,
  metricHint,
  previousText,
  tileMetrics,
} from "@/lib/dashboard/view";
import { firstName, greeting } from "@/lib/display-name";
import { formatRelative } from "@/lib/format";
import { isLeadStatus, STATUS_LABELS } from "@/lib/leads/constants";
import { leadProblem, listClients } from "@/lib/leads/queries";
import { listUnreadMessages } from "@/lib/messages-queries";
import { berlinToday } from "@/lib/tracking/range";
import { AttentionList } from "./attention-list";
import { MessagePopup } from "./message-popup";
import { MetricChart } from "./metric-chart";
import { RecentTabs } from "./recent-tabs";
import {
  AttentionSkeleton,
  ChartSkeleton,
  FiguresSkeleton,
  OverviewSkeleton,
  RowsSkeleton,
} from "./skeletons";

export const metadata = { title: pageTitle("Dashboard") };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const longDate = new Intl.DateTimeFormat("de-DE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Berlin",
});

/** Whose figures are shown. Clients: always their own. Admins: all clients or a chosen one. */
interface Scope {
  session: Session;
  clientId: string | null;
  clientNames: Map<string, string>;
  now: Date;
}

/**
 * Start page of a client: who is waiting, how things are going, what happened last.
 * Every part loads on its own, so the first ones are there while others still count.
 */
export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const session = await requireSession();
  const admin = session.profile.role === "admin";
  const sp = await searchParams;
  const now = new Date();

  const clients = admin ? await listClients() : [];
  const requested = first(sp.client);
  const clientId = admin ? (clients.find((c) => c.id === requested)?.id ?? null) : session.profile.client_id;
  const range = parseDashboardRange(
    { period: first(sp.period), from: first(sp.from), to: first(sp.to) },
    now,
  );
  const scope: Scope = { session, clientId, clientNames: new Map(clients.map((c) => [c.id, c.name])), now };

  const base = admin && clientId ? `/dashboard?client=${clientId}` : "/dashboard";
  const rangeQuery =
    range.period === "custom"
      ? `period=custom&from=${range.firstDay}&to=${range.lastDay}`
      : `period=${range.period}`;
  const name = firstName(session.displayName);
  const organisation = admin
    ? clientId
      ? scope.clientNames.get(clientId)
      : "Alle Kunden"
    : session.clientName;

  return (
    <Page className="">
      {/* Not over the guided tour, which a new account sees first. */}
      {!admin && session.tourSeen && (
        <Suspense fallback={null}>
          <Messages session={session} />
        </Suspense>
      )}
      <PendingRegion className="@container space-y-4 lg:space-y-5">
        <header data-intro="wipe" className="pb-2">
          <p className="text-muted text-[13px] leading-5">
            {[longDate.format(now), organisation].filter(Boolean).join(" · ")}
          </p>
          <h1 className={`${h1Class} mt-1`}>
            {greeting(now)}
            {name && `, ${name}`}
          </h1>
          <div className="text-muted mt-1.5 max-w-2xl text-sm leading-6">
            <Suspense
              fallback={<span className="skeleton inline-block h-3.5 w-72 max-w-full align-middle" />}
            >
              <Waiting {...scope} />
            </Suspense>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-3 @4xl:gap-5">
          <div data-tour="dashboard-attention" className="min-w-0 @4xl:col-span-2">
            <Suspense fallback={<AttentionSkeleton />}>
              <AttentionCard {...scope} />
            </Suspense>
          </div>

          <section
            aria-label="Ihre Zahlen"
            data-tour="dashboard-numbers"
            data-intro="paint"
            className={`${surface} flex min-w-0 flex-col p-5 sm:p-6`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] leading-6 font-semibold tracking-[-0.01em]">Ihre Zahlen</h2>
              <RangePicker
                base={base}
                period={range.period}
                presets={DASHBOARD_PERIODS}
                from={range.firstDay}
                to={range.lastDay}
                today={berlinToday(now)}
              />
              {admin && clients.length > 0 && (
                <FilterSelect
                  label="Kunde"
                  value={clientId ?? ""}
                  options={[
                    { value: "", label: "Alle Kunden", href: `/dashboard?${rangeQuery}` },
                    ...clients.map((c) => ({
                      value: c.id,
                      label: c.name,
                      href: `/dashboard?client=${c.id}&${rangeQuery}`,
                    })),
                  ]}
                  className="w-full"
                />
              )}
            </div>
            <PendingContent className="mt-2 flex flex-1 flex-col">
              <Suspense fallback={<FiguresSkeleton />}>
                <Figures {...scope} range={range} />
              </Suspense>
            </PendingContent>
          </section>
        </div>

        <RecentTabs
          leads={
            <Suspense fallback={<RowsSkeleton />}>
              <LatestLeads {...scope} />
            </Suspense>
          }
          activity={
            <Suspense fallback={<RowsSkeleton />}>
              <ActivityList {...scope} />
            </Suspense>
          }
        />

        {/* Everything for those who want to know more; closed, so the page starts calm. */}
        <details data-intro="paint" className={`${surface} px-5 sm:px-6`}>
          <summary className="flex min-h-14 items-center text-[15px] font-semibold tracking-[-0.01em]">
            Alle Zahlen und Verlauf
          </summary>
          <div className="space-y-5 pb-5 sm:pb-6">
            <p className="text-muted text-sm leading-6">
              <Suspense fallback={null}>
                <Summary clientId={clientId} now={now} />
              </Suspense>
            </p>
            <PendingContent className="space-y-6">
              <Suspense fallback={<OverviewSkeleton />}>
                <Tiles {...scope} range={range} />
              </Suspense>
              <Suspense fallback={<ChartSkeleton />}>
                <Chart {...scope} range={range} />
              </Suspense>
            </PendingContent>
            <QuickActions session={session} clientId={clientId} />
          </div>
        </details>
      </PendingRegion>
    </Page>
  );
}

async function Messages({ session }: { session: Session }) {
  return <MessagePopup messages={await listUnreadMessages(session)} />;
}

/** The one thing to know when the page opens. */
async function Waiting({ clientId, clientNames, now }: Scope) {
  return waitingText(await attentionFor(clientId, clientNames, now));
}

async function Summary({ clientId, now }: { clientId: string | null; now: Date }) {
  const { week, before } = await loadWeek(clientId, now);
  return weekSummary(week, before);
}

function QuickActions({ session, clientId }: { session: Session; clientId: string | null }) {
  const admin = session.profile.role === "admin";
  const client = admin && clientId ? `client=${clientId}` : "";
  const actions: { href: string; label: string; icon: IconName; download?: boolean }[] = [
    { href: `/leads/board${client && `?${client}`}`, label: "Board öffnen", icon: "board" },
    ...(session.features.reports
      ? [{ href: `/reports${client && `?${client}`}`, label: "Auswertung", icon: "reports" as const }]
      : []),
    ...(admin
      ? [{ href: "/admin/clients/new", label: "Kunde anlegen", icon: "plus" as const }]
      : [
          {
            href: "/leads/export?status=all",
            label: "Leads als CSV",
            icon: "download" as const,
            download: true,
          },
        ]),
  ];
  const look =
    "border-line bg-surface shadow-control hover:border-line-strong hover:bg-subtle flex min-h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-[13px] font-medium transition active:scale-[0.975] [&>svg]:text-muted";
  return (
    <nav aria-label="Schnellzugriff" className="flex flex-wrap gap-2">
      {actions.map(({ href, label, icon, download }) =>
        download ? (
          <a key={href} href={href} download className={look}>
            <Icon name={icon} className="size-4" /> {label}
          </a>
        ) : (
          <Link key={href} href={href} className={look}>
            <Icon name={icon} className="size-4" /> {label}
          </Link>
        ),
      )}
    </nav>
  );
}

/** Tiles and chart use the same rows; the cache key is made of plain strings. */
const loadMetrics = cache(
  async (clientId: string | null, campaigns: boolean, website: boolean, query: string, nowMs: number) => {
    const now = new Date(nowMs);
    const range = parseDashboardRange(Object.fromEntries(new URLSearchParams(query)), now);
    const rows = await loadDashboardRows(clientId, range, { campaigns, website });
    return dashboardMetrics(rows, range, now);
  },
);
const metricsFor = ({ clientId, session, now, range }: Scope & { range: DashboardRange }) =>
  loadMetrics(
    clientId,
    session.features.campaigns,
    session.features.website,
    `period=${range.period}&from=${range.firstDay}&to=${range.lastDay}`,
    now.getTime(),
  );

/** Where a figure leads to when it is tapped. */
function metricLinks(
  { session, clientId, range }: Scope & { range: DashboardRange },
  area: VisitArea | null,
): Record<MetricKey, string> {
  const client = session.profile.role === "admin" ? clientId : null;
  const reports = session.features.reports
    ? `/reports${client ? `?client=${client}` : ""}`
    : leadsHref(range, client);
  const pages = `${client ? `/admin/clients/${client}` : ""}/${area ?? "campaigns"}`;
  return {
    leads: leadsHref(range, client),
    contacted: reports,
    response: reports,
    orders: leadsHref(range, client, "won").replace(/&period=[^&]*/, ""),
    value: reports,
    visits: pages,
    conversion: pages,
  };
}

/** Three figures a craftsman asks for, each with a comparison in words. */
async function Figures(props: Scope & { range: DashboardRange }) {
  const data = await metricsFor(props);
  const links = metricLinks(props, data.area);
  return (
    <ul className="divide-line flex flex-1 flex-col divide-y">
      {mainMetrics(data).map((m) => (
        <li key={m.key} className="group/figure relative flex flex-1 flex-col justify-center py-4 last:pb-0">
          <Link
            href={links[m.key]}
            className="text-muted group-hover/figure:text-ink text-sm leading-5 transition-colors after:absolute after:inset-0"
          >
            {METRIC_LABELS[m.key]}
          </Link>
          <p className="mt-0.5 text-[1.75rem] leading-9 font-semibold tracking-[-0.03em]">
            <AnimatedValue value={m.current} kind={m.kind} />
          </p>
          <p className="text-muted text-[13px] leading-5">{comparisonText(m, props.range.period)}</p>
        </li>
      ))}
    </ul>
  );
}

async function Tiles(props: Scope & { range: DashboardRange }) {
  const { range } = props;
  const data = await metricsFor(props);
  const links = metricLinks(props, data.area);

  return (
    <ul className={`${tileGrid} shadow-none @4xl:grid-cols-5`}>
      {tileMetrics(data).map((m) => {
        const delta = deltaView(m);
        return (
          <li
            key={m.key}
            className="group/tile bg-surface hover:bg-subtle relative flex flex-col px-4 pt-4 pb-3 transition-colors sm:px-5 last:@max-4xl:col-span-2"
          >
            <div className="flex items-center justify-between gap-1">
              <Link
                href={links[m.key]}
                className="text-muted text-[13px] leading-5 font-medium after:absolute after:inset-0 focus-visible:-outline-offset-2"
              >
                {METRIC_LABELS[m.key]}
              </Link>
              <InfoTip label={METRIC_LABELS[m.key]}>{metricHint(m.key, data)}</InfoTip>
            </div>
            <p className="mt-1 text-2xl leading-8 font-semibold tracking-[-0.03em]">
              <AnimatedValue value={m.current} kind={m.kind} />
            </p>
            <p className="text-muted flex min-h-5 flex-wrap items-center gap-x-2 text-xs leading-5">
              {delta && <Delta delta={delta} />}
              <span className="truncate">{previousText(m)}</span>
            </p>
            <div className="mt-3">
              <Sparkline
                kind={m.kind}
                points={m.trend.flatMap((value, i) =>
                  value === null ? [] : { label: range.trendBuckets[i]!.label, value },
                )}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

async function Chart(props: Scope & { range: DashboardRange }) {
  const { range } = props;
  const data = await metricsFor(props);
  const previous = range.period === "heute" ? "Gestern" : spanText(range.previous);
  return (
    <section aria-label="Verlauf">
      <MetricChart
        metrics={chartMetrics(data)}
        labels={range.buckets.map((b) => b.label)}
        previousLabels={range.previous.buckets.map((b) => (range.unit === "hour" ? "gestern" : b.label))}
        currentText={range.period === "heute" ? "Heute" : spanText(range)}
        previousText={previous}
      />
    </section>
  );
}

const adminClient = ({ session, clientId }: Scope) =>
  session.profile.role === "admin" && clientId ? `client=${clientId}` : "";

/** The greeting and the card use the same leads. */
const attentionFor = cache(loadAttention);

async function AttentionCard(scope: Scope) {
  const { items, dueCount, newCount, staleCount, noValueCount } = await attentionFor(
    scope.clientId,
    scope.clientNames,
    scope.now,
  );
  const total = dueCount + newCount + staleCount + noValueCount;
  const client = adminClient(scope);
  return (
    <section data-intro="drag" className={`${surface} flex h-full flex-col p-5 sm:p-6`}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-[15px] leading-6 font-semibold tracking-[-0.01em]">Handlungsbedarf</h2>
        {/* "Heute zu tun" knows no filter by client. */}
        {client
          ? newCount > 0 && <MoreLink href={`/leads?status=new&${client}`}>Alle neuen</MoreLink>
          : dueCount + newCount > 0 && <MoreLink href="/heute">Heute zu tun</MoreLink>}
      </div>
      {items.length > 0 ? (
        <>
          <AttentionList items={items} />
          {total > items.length && (
            <p className="text-muted mt-auto pt-3 text-xs">
              Und {total - items.length} weitere. Sie rücken nach, sobald hier etwas erledigt ist.
            </p>
          )}
        </>
      ) : (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState title="Alles erledigt" icon="check" framed={false}>
            Gerade wartet niemand auf Sie. Neue Anfragen erscheinen hier von selbst.
          </EmptyState>
        </div>
      )}
    </section>
  );
}

function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group/link text-muted hover:text-ink inline-flex items-center gap-0.5 text-[13px] font-medium transition-colors"
    >
      {children}
      <Icon
        name="chevron"
        className="size-3.5 transition-transform duration-200 group-hover/link:translate-x-0.5"
      />
    </Link>
  );
}

async function LatestLeads(scope: Scope) {
  const leads = await loadLatestLeads(scope.clientId);
  const client = adminClient(scope);
  return (
    <>
      {leads.length === 0 ? (
        <EmptyState title="Noch keine Leads" framed={false}>
          Sobald jemand das Formular auf der Landingpage abschickt, erscheint die Anfrage hier.
        </EmptyState>
      ) : (
        <ul className="divide-line -mx-2 divide-y">
          {leads.map((lead) => (
            <li
              key={lead.id}
              className="hover:bg-hover relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-2 py-2.5 transition-colors sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_7rem_5.5rem]"
            >
              <div className="min-w-0">
                <Link
                  href={`/leads/${lead.id}`}
                  className={`block truncate text-sm leading-5 after:absolute after:inset-0 ${
                    lead.status === "new" ? "font-semibold" : "font-medium"
                  }`}
                >
                  {lead.name || lead.phone || "Ohne Namen"}
                </Link>
                <p className="text-muted truncate text-xs leading-5">
                  {scope.clientId === null
                    ? scope.clientNames.get(lead.client_id)
                    : (lead.postal_code ?? "Ohne PLZ")}
                  <span className="sm:hidden"> · {formatRelative(lead.created_at, scope.now)}</span>
                </p>
              </div>
              <p className="text-muted truncate text-[13px] max-sm:hidden">
                {leadProblem(lead.fields) ?? "–"}
              </p>
              <div className="flex">
                <StatusBadge status={lead.status} />
              </div>
              <p className="text-muted text-right text-[13px] tabular-nums max-sm:hidden">
                {formatRelative(lead.created_at, scope.now)}
              </p>
            </li>
          ))}
        </ul>
      )}
      {leads.length > 0 && (
        <div className="pt-3">
          <MoreLink href={`/leads${client && `?${client}`}`}>Alle Leads</MoreLink>
        </div>
      )}
    </>
  );
}

const ACTIVITY_ICONS: Record<Activity["type"], IconName> = {
  lead: "leads",
  status_change: "check",
  note: "note",
  reminder_sent: "bell",
};

function activityText(a: Activity): string {
  switch (a.type) {
    case "lead":
      return "ist als neuer Lead eingegangen";
    case "status_change":
      return `steht jetzt auf „${isLeadStatus(a.toStatus) ? STATUS_LABELS[a.toStatus] : "–"}“`;
    case "note":
      return "hat eine neue Notiz";
    case "reminder_sent":
      return "wurde per E-Mail in Erinnerung gerufen";
  }
}

async function ActivityList(scope: Scope) {
  const activity = await loadActivity(scope.clientId);
  const actor = (a: Activity) =>
    a.type === "lead" || a.actor === null
      ? null
      : a.actor.id === scope.session.userId
        ? "von Ihnen"
        : `von ${a.actor.name ?? "Team"}`;
  return activity.length === 0 ? (
    <EmptyState title="Noch nichts passiert" icon="clock" framed={false}>
      Hier sehen Sie, wer wann was geändert hat.
    </EmptyState>
  ) : (
    <ol className="pt-2">
      {activity.map((a) => (
        <li
          key={a.id}
          className="before:bg-line relative flex gap-3 pb-4 before:absolute before:top-7 before:bottom-0 before:left-3 before:w-px last:pb-0 last:before:hidden"
        >
          <span className="bg-subtle text-muted flex size-6 shrink-0 items-center justify-center rounded-full">
            <Icon name={ACTIVITY_ICONS[a.type]} className="size-3.5" />
          </span>
          <div className="min-w-0 pt-0.5">
            <p className="text-[13px] leading-5 break-words">
              <Link href={`/leads/${a.leadId}`} className="font-medium hover:underline">
                {a.leadTitle}
              </Link>{" "}
              <span className="text-muted">{activityText(a)}</span>
            </p>
            {a.type === "note" && a.note && (
              <p className="text-muted line-clamp-2 text-[13px] leading-5 break-words">„{a.note}“</p>
            )}
            <p className="text-muted text-xs leading-5">
              {[formatRelative(a.at, scope.now), actor(a)].filter(Boolean).join(" · ")}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
