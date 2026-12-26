import { PendingContent, PendingRegion } from "@/components/pending";
import { TrendChart } from "@/components/trend-chart";
import { Card, Notice, StatStrip } from "@/components/ui";
import { breakdown, daily, sumRows } from "@/lib/tracking/performance";
import {
  getPerformance,
  getSiteLeads,
  getSitePages,
  hasPageEvents,
  type TrackingSite,
} from "@/lib/tracking/queries";
import type { PerfRange } from "@/lib/tracking/range";
import { pageResults, sumSiteLeads } from "@/lib/tracking/results";
import { PerfControls } from "./controls";
import { formatDay, formatDayLong, formatInt, formatRate } from "./format";
import { delta } from "./result-strip";

const TOP_PAGES = 10;
const decimal = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** How a website is used: visitors, popular pages, where people come from, contact requests. */
export async function WebsiteView({
  clientId,
  sites,
  range,
  siteId,
  basePath,
}: {
  clientId: string;
  sites: TrackingSite[];
  range: PerfRange;
  /** Selected website or null for all. */
  siteId: string | null;
  basePath: string;
}) {
  const siteIds = siteId ? [siteId] : sites.map((s) => s.id);
  const { previous } = range;
  const [rows, prevRows, pages, prevPages, leads, prevLeads, everTracked] = await Promise.all([
    getPerformance(clientId, range.from, range.to, siteIds),
    getPerformance(clientId, previous.from, previous.to, siteIds),
    getSitePages(siteIds, range.from, range.to),
    getSitePages(siteIds, previous.from, previous.to),
    getSiteLeads(clientId, range.from, range.to),
    getSiteLeads(clientId, previous.from, previous.to),
    hasPageEvents(siteIds),
  ]);
  const cur = sumRows(rows);
  const prev = sumRows(prevRows);
  const {
    current,
    previous: before,
    fromLeads,
  } = pageResults(
    { ...cur, leads: sumSiteLeads(leads, siteIds) },
    { ...prev, leads: sumSiteLeads(prevLeads, siteIds) },
  );
  const views = pages.reduce((sum, p) => sum + p.views, 0);
  const prevViews = prevPages.reduce((sum, p) => sum + p.views, 0);
  const perVisit = cur.visits > 0 ? views / cur.visits : null;
  const points = daily(rows, range.days);

  return (
    <PendingRegion className="space-y-5">
      <PerfControls
        sites={sites}
        allLabel="Alle Websites"
        siteId={siteId}
        range={range}
        basePath={basePath}
      />
      <PendingContent className="space-y-5">
        <StatStrip
          stats={[
            {
              label: "Besucher",
              value: formatInt(current.visits),
              hint: "jeder zählt einmal pro Tag",
              delta: delta("count", current.visits, before.visits),
            },
            {
              label: "Seitenaufrufe",
              value: formatInt(views),
              hint: "alle Seiten zusammen",
              delta: delta("count", views, prevViews),
            },
            {
              label: "Seiten pro Besuch",
              value: perVisit === null ? "–" : decimal.format(perVisit),
              hint: "wie viel sich Besucher ansehen",
            },
            {
              label: "Kontaktanfragen",
              value: formatInt(current.requests),
              hint: fromLeads ? "Leads von der Website" : "abgeschickte Formulare",
              delta: delta("count", current.requests, before.requests),
            },
          ]}
        />

        {!everTracked && (
          <Notice tone="info">
            Hier wurde noch kein Besuch gezählt. Sobald die Website angebunden ist, erscheinen die Zahlen von
            selbst.
          </Notice>
        )}

        {range.days.length > 1 && (
          <Card title="Besucher pro Tag" description="Im gewählten Zeitraum.">
            <TrendChart
              points={points.map((p) => ({ label: formatDay(p.day), value: p.visits }))}
              unit="Besucher"
            />
            <details className="mt-5 text-sm">
              <summary className="text-muted hover:text-ink w-fit text-xs transition-colors select-none">
                Zahlen als Tabelle
              </summary>
              <table className="mt-2 w-full max-w-md text-sm">
                <thead className="text-muted text-left text-xs">
                  <tr>
                    <th className="py-1 font-medium">Tag</th>
                    <th className="py-1 text-right font-medium">Besucher</th>
                  </tr>
                </thead>
                <tbody>
                  {[...points].reverse().map((p) => (
                    <tr key={p.day} className="border-line border-t">
                      <td className="py-1">{formatDayLong(p.day)}</td>
                      <td className="py-1 text-right tabular-nums">{formatInt(p.visits)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </Card>
        )}

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          <Card title="Beliebte Seiten" description="Welche Seiten die meisten Besucher ansehen.">
            <ShareBars
              rows={pages
                .slice(0, TOP_PAGES)
                .map((p) => ({ label: p.path === "/" ? "Startseite" : p.path, value: p.visitors }))}
              total={cur.visits}
            />
          </Card>
          <div className="space-y-5">
            <Card title="Herkunft" description="Wo die Besucher vorher waren.">
              <ShareBars
                rows={breakdown(rows, "source").map((r) => ({ label: r.label, value: r.visits }))}
                total={cur.visits}
              />
            </Card>
            <Card title="Handy oder Computer">
              <ShareBars
                rows={breakdown(rows, "device").map((r) => ({ label: r.label, value: r.visits }))}
                total={cur.visits}
              />
            </Card>
          </div>
        </div>
      </PendingContent>
    </PendingRegion>
  );
}

/** Visitors per value with their share of all visitors. */
function ShareBars({ rows, total }: { rows: { label: string; value: number }[]; total: number }) {
  if (rows.length === 0) return <p className="text-muted text-sm">Keine Besuche im Zeitraum.</p>;
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => {
        const share = total > 0 ? r.value / total : 0;
        return (
          <li key={r.label}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate" title={r.label}>
                {r.label}
              </span>
              <span className="shrink-0 font-medium tabular-nums">
                {formatInt(r.value)}
                <span className="text-muted ml-2 inline-block w-12 text-right text-xs font-normal">
                  {formatRate(share)}
                </span>
              </span>
            </div>
            <div aria-hidden className="bg-press mt-1.5 h-1.5 rounded-full">
              <div
                className="bg-accent h-full rounded-full"
                style={{ width: `${Math.min(100, Math.max(1, share * 100))}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
