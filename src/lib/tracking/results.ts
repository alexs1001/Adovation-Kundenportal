import type { SiteLeads } from "./queries";

/** Requests and orders that came from pages, next to their visitors. Pure, no I/O. */

const NONE: SiteLeads = { leads: 0, contacted: 0, won: 0, wonValue: 0 };

/** Adds up the leads of some sites. */
export function sumSiteLeads(bySite: ReadonlyMap<string, SiteLeads>, siteIds: readonly string[]): SiteLeads {
  return siteIds.reduce((sum, id) => {
    const s = bySite.get(id) ?? NONE;
    return {
      leads: sum.leads + s.leads,
      contacted: sum.contacted + s.contacted,
      won: sum.won + s.won,
      wonValue: sum.wonValue + s.wonValue,
    };
  }, NONE);
}

export interface PageResults {
  visits: number;
  /** Requests: leads, or sent forms where the page does not deliver its leads to the portal. */
  requests: number;
  /** Requests per visitor, 0..1. */
  rate: number | null;
  won: number;
  wonValue: number;
}

interface Input {
  visits: number;
  formSubmits: number;
  leads: SiteLeads;
}

/**
 * Figures of two periods, both counted the same way: as soon as leads arrive, they are the
 * requests; before that the forms seen by the visitor count stand in.
 */
export function pageResults(
  current: Input,
  previous: Input,
): { fromLeads: boolean; current: PageResults; previous: PageResults } {
  const fromLeads = current.leads.leads + previous.leads.leads > 0;
  const figures = (p: Input): PageResults => {
    const requests = fromLeads ? p.leads.leads : p.formSubmits;
    return {
      visits: p.visits,
      requests,
      rate: p.visits > 0 ? requests / p.visits : null,
      won: p.leads.won,
      wonValue: p.leads.wonValue,
    };
  };
  return { fromLeads, current: figures(current), previous: figures(previous) };
}
