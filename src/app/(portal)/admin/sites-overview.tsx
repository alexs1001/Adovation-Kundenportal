import Link from "next/link";
import { formatChange, formatInt, formatRate } from "@/components/page-performance/format";
import { Card, Delta, Pill } from "@/components/ui";
import { formatRelative } from "@/lib/format";
import { healthLabel, siteConversion, siteHealth, type SiteHealth } from "@/lib/tracking/overview";
import { change } from "@/lib/tracking/performance";
import { getSiteSummaries, listAllTrackingSites } from "@/lib/tracking/queries";
import { parsePerfRange } from "@/lib/tracking/range";

const HEALTH_TONE = { ok: "ok", stale: "bad", never: "warn", no_domain: "warn" } as const satisfies Record<
  SiteHealth["kind"],
  string
>;

const ZERO = { visits: 0, formSubmits: 0, bookingViews: 0, bookings: 0 };

function Trend({
  kind,
  current,
  previous,
}: {
  kind: "count" | "rate";
  current: number | null;
  previous: number | null;
}) {
  const d = formatChange(change({ kind, current, previous }));
  if (!d) return null;
  return (
    <span className="ml-2 text-xs">
      <Delta delta={d} />
    </span>
  );
}

/** Admin start page: how every landing page and website of every client is doing (last 7 days). */
export async function SitesOverview() {
  const range = parsePerfRange({ period: "7" });
  const [sites, current, previous] = await Promise.all([
    listAllTrackingSites(),
    getSiteSummaries(range.from, range.to),
    getSiteSummaries(range.previous.from, range.previous.to),
  ]);
  const now = new Date();
  const rows = sites
    // Nothing has to arrive any more from a campaign that has ended.
    .filter((site) => !site.campaigns?.ended_at)
    .map((site) => {
      const cur = current.get(site.id);
      const prev = previous.get(site.id);
      return {
        site,
        cur: cur ?? ZERO,
        prev: prev ?? ZERO,
        lastEventAt: cur?.lastEventAt ?? null,
        health: siteHealth(site, cur?.lastEventAt ?? null, now),
      };
    })
    // Problems first, then by traffic.
    .sort(
      (a, b) =>
        Number(a.health.kind === "ok") - Number(b.health.kind === "ok") ||
        b.cur.visits - a.cur.visits ||
        (a.site.clients?.name ?? "").localeCompare(b.site.clients?.name ?? ""),
    );
  const problems = rows.filter((r) => r.health.kind !== "ok").length;

  return (
    <Card
      title="Angebundene Seiten"
      description={
        rows.length === 0
          ? "Seiten, die Besuche ans Portal melden. Einrichten beim Kunden unter „Kampagnen“ oder „Website“."
          : `Letzte 7 Tage im Vergleich zu den 7 Tagen davor.${
              problems > 0
                ? ` ${problems === 1 ? "Eine Seite braucht" : `${problems} Seiten brauchen`} Aufmerksamkeit.`
                : ""
            }`
      }
    >
      {rows.length === 0 ? (
        <p className="text-muted bg-subtle rounded-xl px-4 py-3 text-sm">Noch keine Seite eingerichtet.</p>
      ) : (
        <ul className="divide-line border-line divide-y overflow-hidden rounded-xl border">
          {rows.map(({ site, cur, prev, lastEventAt, health }) => {
            const conv = siteConversion(cur, prev);
            return (
              <li key={site.id} className="hover:bg-subtle relative px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                  <div className="min-w-0">
                    <Link
                      href={
                        // Not connected yet or silent: to the setup, otherwise to the figures.
                        health.kind !== "ok"
                          ? `/admin/clients/${site.client_id}/sites/${site.id}`
                          : `/admin/clients/${site.client_id}/${
                              site.campaign_id ? `campaigns/${site.campaign_id}` : "website"
                            }?site=${site.id}&period=7`
                      }
                      aria-label={`${site.clients?.name ?? "Unbekannter Kunde"}, ${site.label || site.site_id}`}
                      className="text-sm font-medium after:absolute after:inset-0"
                    >
                      {site.clients?.name ?? "Unbekannter Kunde"}
                    </Link>
                    <p className="text-muted truncate text-xs">
                      {site.kind === "website" ? "Website" : `Kampagne „${site.campaigns?.name ?? ""}“`}
                      {` · ${site.label || site.site_id}`}
                      {site.domains.length > 0 && ` · ${site.domains[0]}`}
                    </p>
                  </div>
                  <Pill tone={HEALTH_TONE[health.kind]}>{healthLabel(health)}</Pill>
                </div>
                <dl className="mt-2 grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <dt className="text-muted text-xs">Besucher</dt>
                    <dd className="font-medium tabular-nums">
                      {formatInt(cur.visits)}
                      <Trend kind="count" current={cur.visits} previous={prev.visits} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted text-xs">
                      {conv.goal === "bookings" ? "Buchungen" : "Formulare"}
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {formatInt(conv.goal === "bookings" ? cur.bookings : cur.formSubmits)}
                      <span className="text-muted ml-1.5 text-xs">{formatRate(conv.current)}</span>
                      <Trend kind="rate" current={conv.current} previous={conv.previous} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted text-xs">Letzter Besuch</dt>
                    <dd className="font-medium">{lastEventAt ? formatRelative(lastEventAt, now) : "–"}</dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
