import { SegmentGroup } from "@/components/glider";
import { FilterLink } from "@/components/pending";
import { RangePicker } from "@/components/range-picker";
import { segment } from "@/components/ui";
import type { TrackingSite } from "@/lib/tracking/queries";
import { berlinToday, PERF_PERIODS, type PerfRange } from "@/lib/tracking/range";
import { formatDayLong } from "./format";

type Params = Record<string, string | null | undefined>;

export function perfHref(basePath: string, params: Params): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  const s = qs.toString();
  return s ? `${basePath}?${s}` : basePath;
}

export const rangeToParams = (range: PerfRange): Params =>
  range.period === "custom"
    ? { period: "custom", from: range.firstDay, to: range.lastDay }
    : { period: range.period };

/** Choice of page and period above the figures. Needs a PendingRegion around it. */
export function PerfControls({
  sites,
  allLabel,
  siteId,
  range,
  basePath,
  keep = {},
}: {
  sites: TrackingSite[];
  allLabel: string;
  siteId: string | null;
  range: PerfRange;
  basePath: string;
  /** Other parameters that stay in the address. */
  keep?: Params;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-3">
        {sites.length > 1 && (
          <SegmentGroup label="Seite">
            {[{ id: null, label: allLabel, site_id: "" }, ...sites].map((s) => (
              <FilterLink
                key={s.id}
                href={perfHref(basePath, { ...rangeToParams(range), ...keep, site: s.id })}
                aria-current={siteId === s.id ? "true" : undefined}
                className={segment(siteId === s.id)}
              >
                {s.label || s.site_id}
              </FilterLink>
            ))}
          </SegmentGroup>
        )}
        <RangePicker
          base={perfHref(basePath, { ...keep, site: siteId })}
          period={range.period}
          presets={PERF_PERIODS.filter((p) => p.value !== "custom")}
          from={range.firstDay}
          to={range.lastDay}
          today={berlinToday()}
        />
      </div>
      <p className="text-muted text-[13px]">{rangeText(range)}</p>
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
