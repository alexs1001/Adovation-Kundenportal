import Link from "next/link";
import { TrendChart } from "@/components/trend-chart";
import { Card, inputClass, primaryButton, segment, segmentGroup, StatStrip } from "@/components/ui";
import {
  breakdown,
  change,
  daily,
  funnel,
  hasBookingSteps,
  hasVariants,
  kpis,
  sumRows,
  type Dimension,
} from "@/lib/tracking/performance";
import { getFunnelSteps, getPerformance, hasPageEvents, type TrackingSite } from "@/lib/tracking/queries";
import { funnelSteps, segmentFunnels, visitCount } from "@/lib/tracking/steps";
import { PERF_PERIODS, type PerfRange } from "@/lib/tracking/range";
import { BreakdownTable, FunnelChart } from "./charts";
import { formatChange, formatDay, formatDayLong, formatInt, formatRate } from "./format";
import { SnippetBox } from "./snippet-box";
import { SegmentComparison, StepFunnel } from "./step-funnel";

interface Props {
  clientId: string;
  sites: TrackingSite[];
  range: PerfRange;
  /** Selected site (uuid) or null for all sites of the client. */
  siteId: string | null;
  /** Dimension of the step-by-step funnel comparison. */
  compare: Dimension;
  /** Page the controls link to, e.g. /performance or /admin/clients/<id>/performance. */
  basePath: string;
  appUrl: string;
  admin: boolean;
}

function href(basePath: string, params: Record<string, string | null | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  const s = qs.toString();
  return s ? `${basePath}?${s}` : basePath;
}

export async function PerformanceView({
  clientId,
  sites,
  range,
  siteId,
  compare,
  basePath,
  appUrl,
  admin,
}: Props) {
  if (sites.length === 0) {
    return (
      <Card title="Noch keine Seite eingerichtet">
        <p className="text-muted text-sm leading-6">
          {admin ? (
            <>
              Legen Sie unter <Link href={`/admin/clients/${clientId}`}>„Übersicht“ → „Seiten-Tracking“</Link>{" "}
              eine Seite an. Danach erscheint hier das Snippet zum Einbauen.
            </>
          ) : (
            "Adovation richtet die Messung Ihrer Landingpages ein. Danach sehen Sie hier, wie viele Besucher Ihre Seiten haben und wie viele davon anfragen oder einen Termin buchen."
          )}
        </p>
      </Card>
    );
  }

  const [rows, prevRows, stepRows, everTracked] = await Promise.all([
    getPerformance(clientId, range.from, range.to, siteId),
    getPerformance(clientId, range.previous.from, range.previous.to, siteId),
    getFunnelSteps(clientId, range.from, range.to, siteId),
    hasPageEvents(clientId, siteId),
  ]);
  const shownSites = siteId ? sites.filter((s) => s.id === siteId) : sites;
  const keep = { site: siteId, vergleich: compare === "device" ? null : compare };
  const rangeParams =
    range.period === "custom"
      ? { period: "custom", from: range.firstDay, to: range.lastDay }
      : { period: range.period };

  const controls = (
    <div className="space-y-3">
      {sites.length > 1 && (
        <div className={segmentGroup} aria-label="Seite">
          <Link
            href={href(basePath, { ...rangeParams, vergleich: keep.vergleich })}
            className={segment(siteId === null)}
          >
            Alle Seiten
          </Link>
          {sites.map((s) => (
            <Link
              key={s.id}
              href={href(basePath, { ...rangeParams, site: s.id, vergleich: keep.vergleich })}
              className={segment(siteId === s.id)}
            >
              {s.label || s.site_id}
            </Link>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div className={segmentGroup} aria-label="Zeitraum">
          {PERF_PERIODS.filter((p) => p.value !== "custom").map((p) => (
            <Link
              key={p.value}
              href={href(basePath, { ...keep, period: p.value })}
              className={segment(range.period === p.value)}
            >
              {p.label}
            </Link>
          ))}
        </div>
        <details className="relative">
          <summary
            className={`${segment(range.period === "custom")} list-none select-none [&::-webkit-details-marker]:hidden`}
          >
            Eigener Zeitraum
          </summary>
          <form
            action={basePath}
            className="border-line bg-surface absolute left-0 z-10 mt-2 flex w-72 flex-col gap-2 rounded-2xl border p-4 shadow-lg"
          >
            <input type="hidden" name="period" value="custom" />
            {siteId && <input type="hidden" name="site" value={siteId} />}
            {keep.vergleich && <input type="hidden" name="vergleich" value={keep.vergleich} />}
            <label className="text-sm">
              Von
              <input
                type="date"
                name="from"
                required
                defaultValue={range.firstDay}
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <label className="text-sm">
              Bis
              <input
                type="date"
                name="to"
                required
                defaultValue={range.lastDay}
                className={`mt-1 ${inputClass}`}
              />
            </label>
            <button type="submit" className={primaryButton}>
              Anzeigen
            </button>
          </form>
        </details>
      </div>
      <p className="text-muted text-sm">{rangeText(range)}</p>
    </div>
  );

  if (!everTracked) {
    return (
      <div className="space-y-6">
        <Card
          title="Noch keine Besuche gemessen"
          description="Sobald das Snippet auf der Landingpage eingebaut ist und die Domain hinterlegt ist, erscheinen hier die ersten Zahlen, meist schon nach wenigen Minuten."
        >
          <ol className="list-decimal space-y-3 pl-5 text-sm leading-6">
            <li>
              Snippet kopieren und auf <strong className="font-medium">jeder Seite des Funnels</strong> in den{" "}
              <code>&lt;head&gt;</code> einfügen (Landingpage, Formularseite, Terminseite).
              <div className="mt-2 space-y-2">
                {shownSites.map((s) => (
                  <div key={s.id}>
                    {shownSites.length > 1 && (
                      <p className="text-muted mb-1 text-xs">{s.label || s.site_id}</p>
                    )}
                    <SnippetBox appUrl={appUrl} siteId={s.site_id} />
                  </div>
                ))}
              </div>
            </li>
            <li>
              Die Domain der Seite muss {admin ? "unter „Übersicht“ → „Seiten-Tracking“" : "bei Adovation"}{" "}
              hinterlegt sein, sonst werden Besuche abgewiesen.
              {shownSites.some((s) => s.domains.length === 0) && (
                <span className="text-warn mt-1 block">
                  Bei{" "}
                  {shownSites.filter((s) => s.domains.length === 0).length === 1
                    ? "einer Seite"
                    : "einigen Seiten"}{" "}
                  ist noch keine Domain eingetragen.
                </span>
              )}
            </li>
            <li>
              Seitenaufrufe zählt das Snippet von selbst. Schritte, Formular und Buchung kommen über den{" "}
              <code>dataLayer</code>: <code>page_step_view</code> (mit <code>page_name</code>),{" "}
              <code>lead_form_submit</code> und <code>calendly_termin_gebucht</code>.
            </li>
          </ol>
        </Card>
      </div>
    );
  }

  const cur = sumRows(rows);
  const prev = sumRows(prevRows);
  const withBooking = hasBookingSteps(cur, prev);
  const tiles = kpis(cur, prev).filter(
    (k) => withBooking || (k.key !== "bookings" && k.key !== "conversion"),
  );
  if (!withBooking) {
    tiles.push({
      key: "conversion",
      label: "Gesamt-Conversion",
      hint: "Besucher → Formular abgeschickt",
      kind: "rate",
      current: cur.visits > 0 ? cur.formSubmits / cur.visits : null,
      previous: prev.visits > 0 ? prev.formSubmits / prev.visits : null,
    });
  }
  const points = daily(rows, range.days);
  const steps = funnelSteps(stepRows, visitCount(stepRows));
  const variants = hasVariants(rows);
  const compareBy: Dimension = compare === "variant" && !variants ? "device" : compare;
  const goalLabel = withBooking ? "Buchungen" : "Formulare";

  return (
    <div className="space-y-6">
      {controls}

      <StatStrip
        stats={tiles.map((k) => ({
          label: k.label,
          value: k.kind === "count" ? formatInt(k.current ?? 0) : formatRate(k.current),
          hint: k.hint,
          delta: formatChange(change(k)) ?? { text: "kein Vergleich möglich", direction: "flat" },
        }))}
      />

      <Card
        title="Funnel"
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
              href(basePath, { ...rangeParams, site: siteId, vergleich: d === "device" ? null : d })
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
              <summary className="text-muted cursor-pointer select-none">Zahlen als Tabelle</summary>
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
        description={`Conversion = ${goalLabel} je Besucher. Quelle ist utm_source oder, falls keine angegeben ist, die verweisende Seite.`}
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
    </div>
  );
}

const berlinTime = new Intl.DateTimeFormat("de-DE", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Berlin",
});

/** "19. Dez. 2026 – 25. Dez. 2026 · Vergleich mit …", single days without a dash. */
function rangeText(range: PerfRange): string {
  const span = (first: string, last: string) =>
    first === last ? formatDayLong(first) : `${formatDayLong(first)} – ${formatDayLong(last)}`;
  const current =
    range.period === "heute"
      ? `Heute, ${formatDayLong(range.firstDay)}`
      : range.period === "gestern"
        ? `Gestern, ${formatDayLong(range.firstDay)}`
        : span(range.firstDay, range.lastDay);
  const previous = range.previous.cutoff
    ? `gestern bis ${berlinTime.format(new Date(range.previous.cutoff))} Uhr`
    : span(range.previous.firstDay, range.previous.lastDay);
  return `${current} · Vergleich mit ${previous}`;
}
