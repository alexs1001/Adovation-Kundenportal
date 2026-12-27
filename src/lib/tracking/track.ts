import { createHash } from "node:crypto";
import { z } from "zod";
import { hostAllowed, SITE_ID_PATTERN } from "./sites";

export const MAX_TRACK_BODY_BYTES = 4 * 1024;

export const TRACK_RATE_LIMIT = {
  /** Per visitor and site. A real visitor sends a handful of events per visit. */
  perVisitor: { limit: 60, windowSeconds: 10 * 60 },
} as const;

export const TRACK_EVENTS = ["page_view", "step_view", "form_submit", "booking"] as const;
export type TrackEvent = (typeof TRACK_EVENTS)[number];

export interface TrackSite {
  id: string;
  domains: string[];
  /**
   * Landing pages of the same client that lie below an address of their own, e.g. "/keller".
   * Only filled for websites: their code also runs on such pages.
   */
  landingPages: { id: string; siteId: string; path: string; domains: string[] }[];
}

export interface NewPageEvent {
  site_id: string;
  event: TrackEvent;
  step: string | null;
  path: string | null;
  referrer_host: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  device: "mobile" | "desktop";
  visitor_hash: string;
}

export interface TrackDeps {
  findSite(siteId: string): Promise<TrackSite | null>;
  /** Whether any site allows this hostname (for CORS preflight, which has no body). */
  isKnownHost(host: string): Promise<boolean>;
  /** Salt of the current day; rotates daily, old salts are destroyed. */
  dailySalt(): Promise<string>;
  /** true = allowed. */
  hitRateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean>;
  insertEvent(event: NewPageEvent): Promise<void>;
  log(event: string, data: Record<string, unknown>): void;
}

const BOT_UA =
  /bot\b|bot\/|crawl|spider|slurp|scrape|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|curl|wget|python|httpclient|okhttp|axios|node-fetch|undici|go-http|java\/|libwww|phantom|selenium|puppeteer|playwright|monitor|uptime|pingdom/i;

const MOBILE_UA = /mobi|android|iphone|ipod|ipad|windows phone/i;

/** Very simple user-agent bot filter. Empty user agents are treated as bots. */
export const isBot = (userAgent: string | null) => !userAgent || BOT_UA.test(userAgent);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(2000)
    .transform((v) => (v ? v.slice(0, max) : null))
    .nullish()
    .transform((v) => v ?? null);

export const trackPayloadSchema = z.object({
  site_id: z.string().min(4).max(64).regex(SITE_ID_PATTERN),
  event: z.enum(TRACK_EVENTS),
  step: optionalText(120),
  path: optionalText(300),
  referrer: optionalText(2000),
  utm_source: optionalText(150),
  utm_medium: optionalText(150),
  utm_campaign: optionalText(150),
  utm_content: optionalText(150),
  device: z.enum(["mobile", "desktop"]).nullish(),
  // Accepted for completeness; the server's receive time is stored instead,
  // because visitors' clocks are unreliable.
  timestamp: z.union([z.number(), z.string()]).nullish(),
});

/** Path without query string or fragment (those may contain personal data). */
export function cleanPath(path: string | null): string | null {
  if (!path) return null;
  const cut = path.split(/[?#]/)[0]!.trim();
  return cut ? cut.slice(0, 300) : null;
}

/** Hostname of the referrer, without "www.". Same-site referrers count as none. */
export function referrerHost(referrer: string | null, ownHost: string): string | null {
  if (!referrer) return null;
  let host: string;
  try {
    host = new URL(referrer.includes("://") ? referrer : `https://${referrer}`).hostname.toLowerCase();
  } catch {
    return null;
  }
  host = host.replace(/^www\./, "");
  if (!host || host === ownHost.toLowerCase().replace(/^www\./, "")) return null;
  return host.slice(0, 253);
}

export function visitorHash(ip: string, userAgent: string, salt: string, siteId: string): string {
  return createHash("sha256").update(`${ip}\n${userAgent}\n${salt}\n${siteId}`).digest("hex").slice(0, 32);
}

/** "/keller" contains "/keller" and "/keller/danke", but not "/kellerbar". */
function isBelow(path: string, base: string): boolean {
  const b = base.replace(/\/+$/, "");
  return b !== "" && (path === b || path.startsWith(`${b}/`));
}

/**
 * Where a visit counts. A landing page of a campaign that lies below the website's address
 * keeps its visits, so nobody is counted for the campaign and the website at once.
 */
export function resolveSite(
  site: TrackSite,
  siteId: string,
  host: string,
  path: string | null,
): { id: string; siteId: string } {
  const page = site.landingPages
    .filter((p) => isBelow(path ?? "/", p.path) && hostAllowed(host, p.domains))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return page ? { id: page.id, siteId: page.siteId } : { id: site.id, siteId };
}

function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

function originHost(request: Request): { origin: string; host: string } | null {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return { origin, host: url.hostname.toLowerCase() };
  } catch {
    return null;
  }
}

function corsHeaders(origin: string | null): Record<string, string> {
  return origin
    ? {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "content-type",
        "access-control-max-age": "86400",
        vary: "Origin",
      }
    : { vary: "Origin" };
}

const respond = (status: number, origin: string | null, body?: unknown) =>
  body === undefined
    ? new Response(null, { status, headers: { "cache-control": "no-store", ...corsHeaders(origin) } })
    : Response.json(body, { status, headers: { "cache-control": "no-store", ...corsHeaders(origin) } });

async function readBody(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_TRACK_BODY_BYTES) return null;
  const body = await request.text();
  return Buffer.byteLength(body, "utf8") > MAX_TRACK_BODY_BYTES ? null : body;
}

/** OPTIONS /api/track: CORS preflight, only for hostnames some site allows. */
export async function handleTrackPreflight(request: Request, deps: TrackDeps): Promise<Response> {
  const o = originHost(request);
  if (!o || !(await deps.isKnownHost(o.host.replace(/^www\./, "")))) {
    return respond(403, null);
  }
  return respond(204, o.origin);
}

/**
 * POST /api/track. Accepts one event from a landing page (via t.js).
 * Pure request handling; all I/O goes through `deps`.
 *
 * Responses: 204 accepted (also for filtered bots, so they learn nothing),
 * 400 invalid, 403 origin not allowed, 404 unknown site, 413 too large,
 * 415 wrong content type, 429 rate limited.
 */
export async function handleTrack(request: Request, deps: TrackDeps): Promise<Response> {
  const o = originHost(request);

  // sendBeacon sends text/plain, which avoids a CORS preflight.
  const contentType = (request.headers.get("content-type") ?? "text/plain").toLowerCase();
  if (!contentType.startsWith("text/plain") && !contentType.startsWith("application/json")) {
    return respond(415, null, { error: "unsupported_media_type" });
  }
  const body = await readBody(request);
  if (body === null) return respond(413, null, { error: "payload_too_large" });

  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return respond(400, null, { error: "invalid_json" });
  }
  const parsed = trackPayloadSchema.safeParse(raw);
  if (!parsed.success) return respond(400, null, { error: "invalid_payload" });
  const p = parsed.data;

  const site = await deps.findSite(p.site_id);
  if (!site) return respond(404, null, { error: "unknown_site" });

  // Only browsers on the client's own domains may send events.
  if (!o || !hostAllowed(o.host, site.domains)) {
    deps.log("track_origin_rejected", { site: p.site_id });
    return respond(403, null, { error: "origin_not_allowed" });
  }

  const userAgent = request.headers.get("user-agent");
  if (isBot(userAgent)) return respond(204, o.origin);

  const path = cleanPath(p.path);
  const target = resolveSite(site, p.site_id, o.host, path);
  const hash = visitorHash(clientIp(request), userAgent!, await deps.dailySalt(), target.siteId);

  const { limit, windowSeconds } = TRACK_RATE_LIMIT.perVisitor;
  if (!(await deps.hitRateLimit(`track:${target.id}:${hash}`, limit, windowSeconds))) {
    deps.log("track_rate_limited", { site: p.site_id });
    return respond(429, o.origin, { error: "rate_limited" });
  }

  await deps.insertEvent({
    site_id: target.id,
    event: p.event,
    step: p.step,
    path,
    referrer_host: referrerHost(p.referrer, o.host),
    utm_source: p.utm_source?.toLowerCase() ?? null,
    utm_medium: p.utm_medium?.toLowerCase() ?? null,
    utm_campaign: p.utm_campaign,
    utm_content: p.utm_content,
    device: p.device ?? (MOBILE_UA.test(userAgent!) ? "mobile" : "desktop"),
    visitor_hash: hash,
  });
  return respond(204, o.origin);
}
