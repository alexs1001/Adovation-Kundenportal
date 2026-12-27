import Link from "next/link";
import { formatInt, formatRate } from "@/components/page-performance/format";
import { Icon } from "@/components/icons";
import { Pill, surface } from "@/components/ui";
import type { Campaign } from "@/lib/campaigns";
import { formatMetric } from "@/lib/metrics";
import type { PageResults } from "@/lib/tracking/results";

export function CampaignPill({ campaign }: { campaign: Pick<Campaign, "ended_at" | "sites"> }) {
  if (campaign.ended_at) return <Pill tone="neutral">Beendet</Pill>;
  if (campaign.sites.length === 0) return <Pill tone="warn">Noch ohne Landingpage</Pill>;
  return <Pill tone="ok">Läuft</Pill>;
}

export const landingPageCount = (n: number) => (n === 1 ? "1 Landingpage" : `${n} Landingpages`);

/** Campaigns with their figures of the last 30 days. The same for admins and clients. */
export function CampaignList({
  campaigns,
  results,
  basePath,
}: {
  campaigns: Campaign[];
  results: Map<string, PageResults>;
  basePath: string;
}) {
  return (
    <section aria-label="Kampagnen">
      <p className="text-muted mb-3 text-[13px]">Zahlen der letzten 30 Tage</p>
      <ul className="space-y-3">
        {campaigns.map((c) => {
          const r = results.get(c.id);
          return (
            <li
              key={c.id}
              className={`${surface} hover:border-line-strong group relative p-5 transition-colors sm:px-6`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={`${basePath}/${c.id}`}
                    className="block text-[15px] leading-6 font-semibold tracking-[-0.01em] break-words after:absolute after:inset-0 after:rounded-2xl"
                  >
                    {c.name}
                  </Link>
                  <p className="text-muted text-[13px]">{landingPageCount(c.sites.length)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <CampaignPill campaign={c} />
                  <Icon
                    name="chevron"
                    className="text-muted size-4 transition-transform group-hover:translate-x-0.5"
                  />
                </div>
              </div>
              {r && c.sites.length > 0 && (
                <dl className="mt-4 grid grid-cols-3 gap-x-4">
                  {(
                    [
                      ["Anfragen", formatInt(r.requests)],
                      ["Aufträge", formatInt(r.won)],
                      ["Auftragswert", formatMetric(r.wonValue, "currency")],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-muted text-xs">{label}</dt>
                      <dd className="mt-0.5 truncate text-lg font-semibold tracking-tight tabular-nums">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {r && c.sites.length > 0 && r.visits > 0 && (
                <p className="text-muted mt-3 text-[13px] leading-5">
                  {r.visits === 1 ? "1 Besucher" : `${formatInt(r.visits)} Besucher`}, Anfragequote{" "}
                  {formatRate(r.rate)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
