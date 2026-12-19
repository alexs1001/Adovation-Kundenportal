import type { Dimension } from "./performance";
import { parsePerfRange, type PerfRange } from "./range";

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Range and site selection from the tab's URL. Unknown site ids mean "all sites". */
export function readPerfParams(
  sp: Record<string, string | string[] | undefined>,
  siteIds: readonly string[],
  now: Date = new Date(),
): { range: PerfRange; siteId: string | null; compare: Dimension } {
  const site = first(sp.site);
  const compare = first(sp.vergleich);
  return {
    compare: compare === "source" || compare === "variant" ? compare : "device",
    range: parsePerfRange({ period: first(sp.period), from: first(sp.from), to: first(sp.to) }, now),
    siteId: site && siteIds.includes(site) ? site : null,
  };
}
