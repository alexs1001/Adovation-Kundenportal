import { randomBytes } from "node:crypto";

export const SITE_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Public site id, readable and unguessable enough to avoid collisions: "<slug>-<10 hex>". */
export function generateSiteId(clientSlug: string): string {
  const base = clientSlug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-$/, "");
  const suffix = randomBytes(5).toString("hex");
  return base ? `${base}-${suffix}` : `site-${suffix}`;
}

const HOSTNAME = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/**
 * Hostname from what an admin types: "https://www.Example.de/pfad" -> "www.example.de".
 * Returns null for anything that is not a public hostname (no IPs, no localhost, no ports).
 */
export function normalizeDomain(input: string): string | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;
  let host: string;
  try {
    host = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`).hostname;
  } catch {
    return null;
  }
  host = host.replace(/\.$/, "");
  return HOSTNAME.test(host) ? host : null;
}

/**
 * Address of a page as an admin pastes it: "https://www.example.de/keller/?gclid=1" gives
 * the domain and the path "/keller". Null if there is no public domain in it.
 */
export function parsePageAddress(input: string): { domain: string; path: string } | null {
  const domain = normalizeDomain(input);
  if (!domain) return null;
  const trimmed = input.trim();
  const { pathname } = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
  const path = pathname.replace(/\/+$/, "") || "/";
  return path.length <= 300 ? { domain, path } : null;
}

/** Address of a site for links and texts, without a domain null. */
export const siteUrl = (site: { domains: readonly string[]; path: string }): string | null =>
  site.domains[0] ? `https://${site.domains[0]}${site.path === "/" ? "" : site.path}` : null;

/** Splits a list typed into a textarea (commas, spaces, line breaks). */
export function parseDomainList(input: string): { domains: string[]; invalid: string[] } {
  const parts = input
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const domains: string[] = [];
  const invalid: string[] = [];
  for (const part of parts) {
    const host = normalizeDomain(part);
    if (!host) invalid.push(part);
    else if (!domains.includes(host)) domains.push(host);
  }
  return { domains, invalid };
}

/**
 * Whether a request origin hostname may send events for a site. "www." is
 * treated as the same site in both directions, nothing else (no wildcards).
 */
export function hostAllowed(host: string, domains: readonly string[]): boolean {
  const bare = host.toLowerCase().replace(/^www\./, "");
  return domains.some((d) => d.replace(/^www\./, "") === bare);
}

/** The HTML a landing page includes. */
export function snippetFor(appUrl: string, siteId: string): string {
  const origin = appUrl.replace(/\/+$/, "");
  return `<script defer src="${origin}/t.js" data-site="${siteId}"></script>`;
}
