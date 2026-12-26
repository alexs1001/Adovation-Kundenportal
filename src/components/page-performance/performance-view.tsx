import { TrendChart } from "@/components/trend-chart";
import { PendingContent, PendingRegion } from "@/components/pending";
import { Card, Notice } from "@/components/ui";
import {
  breakdown,
  daily,
  funnel,
  hasBookingSteps,
  hasVariants,
  sumRows,
  type Dimension,
} from "@/lib/tracking/performance";
import {
  getFunnelSteps,
  getPerformance,
  getSiteLeads,
  hasPageEvents,
  type TrackingSite,
} from "@/lib/tracking/queries";
import { pageResults, sumSiteLeads } from "@/lib/tracking/results";
import { funnelSteps, segmentFunnels, visitCount } from "@/lib/tracking/steps";
import type { PerfRange } from "@/lib/tracking/range";
import { BreakdownTable, FunnelChart } from "./charts";
import { PerfControls, perfHref, rangeToParams } from "./controls";
import { formatDay, formatDayLong, formatInt } from "./format";
import { delta, ResultStrip } from "./result-strip";
import { SegmentComparison, StepFunnel } from "./step-funnel";

interface Props {
  clientId: string;
  /** Landing pages of the campaign. */
  sites: TrackingSite[];
  range: PerfRange;
  /** Selected landing page or null for all of the campaign. */
  siteId: string | null;
  /** Dimension of the step-by-step funnel comparison. */
  compare: Dimension;
  /** Page the controls link to. */
  basePath: string;
}

/** How a campaign performs: visitors, requests, orders and where visitors leave. */
export async function PerformanceView({ clientId, sites, range, siteId, compare, basePath }: Props) {
  const siteIds = siteId ? [siteId] : sites.map((s) => s.id);
  const { previous } = range;
  const [rows, prevRows, stepRows, leads, prevLeads, everTracked] = await Promise.all([
    getPerformance(clientId, range.from, range.to, siteIds),
    getPerformance(clientId, previous.from, previous.to, siteIds),
    getFunnelSteps(clientId, range.from, range.to, siteIds),
    getSiteLeads(clientId, range.from, range.to),
    getSiteLeads(clientId, previous.from, previous.to),
    hasPageEvents(siteIds),
  ]);
  const vergleich = compare === "device" ? null : compare;
  const rangeParams = rangeToParams(range);

  const cur = sumRows(rows);
  const prev = sumRows(prevRows);
  const withBooking = hasBookingSteps(cur, prev);
  const results = pageResults(
    { ...cur, leads: sumSiteLeads(leads, siteIds) },
    { ...prev, leads: sumSiteLeads(prevLeads, siteIds) },
  );
  const points = daily(rows, range.days);
  const steps = funnelSteps(stepRows, visitCount(stepRows));
  const variants = hasVariants(rows);
  const compareBy: Dimension = compare === "variant" && !variants ? "device" : compare;
  const goalLabel = withBooking ? "Buchungen" : "Formulare";

  return (
    <PendingRegion className="space-y-5">
      <PerfControls
        sites={sites}
        allLabel="Alle Landingpages"
        siteId={siteId}
        range={range}
        basePath={basePath}
        keep={{ vergleich }}
      />
      <PendingContent className="space-y-5">
        <ResultStrip
          results={results}
          extra={
            withBooking
              ? [
                  {
                    label: "Termine gebucht",
                    value: formatInt(cur.bookings),
                    delta: delta("count", cur.bookings, prev.bookings),
                  },
                ]
              : []
          }
        />

        {!everTracked && (
          <Notice tone="info">
            Hier wurde noch kein Besuch gezählt. Sobald die Landingpage angebunden ist, erscheinen die Zahlen
            von selbst.
          </Notice>
        )}

        <Card
          title="Vom Besuch zur Anfrage"
          description="Wie viele Besucher welchen Schritt erreicht haben. Jeder Besucher zählt einmal pro Tag."
        >
          <FunnelChart stages={funnel(cur, withBooking)} />
        </Card>

        {steps.length > 0 && (
          <>
            <StepFunnel steps={steps} />
            <SegmentComparison
              steps={steps}
              segments={segmentFunnels(stepRows, compareBy)}
              dimension={compareBy}
              withVariant={variants}
              hrefFor={(d) =>
                perfHref(basePath, { ...rangeParams, site: siteId, vergleich: d === "device" ? null : d })
              }
            />
          </>
        )}

        {range.days.length > 1 && (
          <Card title="Verlauf" description="Pro Tag im gewählten Zeitraum.">
            <div className="grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-2">
              <section className="space-y-5">
                <h3 className="text-sm font-medium">Besucher</h3>
                <TrendChart
                  points={points.map((p) => ({ label: formatDay(p.day), value: p.visits }))}
                  unit="Besucher"
                />
              </section>
              <section className="space-y-5">
                <h3 className="text-sm font-medium">
                  {withBooking ? "Gebuchte Termine" : "Abgeschickte Formulare"}
                </h3>
                <TrendChart
                  points={points.map((p) => ({
                    label: formatDay(p.day),
                    value: withBooking ? p.bookings : p.formSubmits,
                  }))}
                  unit={goalLabel}
                />
              </section>
              <details className="text-sm lg:col-span-2">
                <summary className="text-muted hover:text-ink w-fit text-xs transition-colors select-none">
                  Zahlen als Tabelle
                </summary>
                <table className="mt-2 w-full max-w-md text-sm">
                  <thead className="text-muted text-left text-xs">
                    <tr>
                      <th className="py-1 font-medium">Tag</th>
                      <th className="py-1 text-right font-medium">Besucher</th>
                      <th className="py-1 text-right font-medium">Formulare</th>
                      {withBooking && <th className="py-1 text-right font-medium">Buchungen</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {[...points].reverse().map((p) => (
                      <tr key={p.day} className="border-line border-t">
                        <td className="py-1">{formatDayLong(p.day)}</td>
                        <td className="py-1 text-right tabular-nums">{formatInt(p.visits)}</td>
                        <td className="py-1 text-right tabular-nums">{formatInt(p.formSubmits)}</td>
                        {withBooking && (
                          <td className="py-1 text-right tabular-nums">{formatInt(p.bookings)}</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </div>
          </Card>
        )}

        <Card
          title="Aufschlüsselung"
          description={`Conversion = ${goalLabel} je Besucher. Quelle ist die Angabe aus der Anzeige (utm_source) oder, falls sie fehlt, die Seite davor.`}
        >
          <div className="space-y-5">
            <BreakdownTable title="Quelle" rows={breakdown(rows, "source")} withBooking={withBooking} />
            <BreakdownTable title="Gerät" rows={breakdown(rows, "device")} withBooking={withBooking} />
            {variants && (
              <BreakdownTable
                title="A/B-Variante (utm_content)"
                rows={breakdown(rows, "variant")}
                withBooking={withBooking}
              />
            )}
          </div>
        </Card>
      </PendingContent>
    </PendingRegion>
  );
}
