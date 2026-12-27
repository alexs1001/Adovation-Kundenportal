/** Which campaign or website a lead came from. Pure, no I/O. */

/** Embedded with the lead: its landing page or website and the campaign around it. */
export const ORIGIN_COLUMNS = "tracking_sites(label, kind, campaigns(name))" as const;

export interface OriginLead {
  /** What the landing page itself sent as campaign. */
  campaign: string | null;
  tracking_sites: {
    label: string;
    kind: "landing_page" | "website";
    campaigns: { name: string } | null;
  } | null;
}

/** The names given in the portal win over what the page sent with the form. */
export function leadOrigin(lead: OriginLead): { kind: "campaign" | "website"; name: string } | null {
  const site = lead.tracking_sites;
  if (site?.kind === "website") return { kind: "website", name: site.label || "Website" };
  const name = site?.campaigns?.name ?? lead.campaign;
  return name ? { kind: "campaign", name } : null;
}
