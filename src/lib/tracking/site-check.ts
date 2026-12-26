import { hostAllowed, normalizeDomain } from "./sites";

/** Looks at a client's page from outside: is the counting code in it? */

export type CodeCheck =
  | { state: "found" }
  | { state: "missing" }
  /** The page sends visitors to an address that is not entered for it. */
  | { state: "moved"; host: string }
  | { state: "unreachable"; status: number | null };

export interface SiteCheckDeps {
  fetch(url: string, init: RequestInit): Promise<Response>;
  /** IP addresses of a hostname. */
  resolve(host: string): Promise<string[]>;
}

const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 4;
const MAX_BYTES = 2 * 1024 * 1024;

/** Addresses that belong to the machine or its network, never to a public website. */
export function isPrivateAddress(ip: string): boolean {
  const v4 = /^(?:::ffff:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/i.exec(ip);
  if (v4) {
    const a = Number(v4[1]);
    const b = Number(v4[2]);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0)) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  // Public IPv6 addresses are 2000::/3.
  return !/^[23][0-9a-f]{3}:/i.test(ip);
}

async function readLimited(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    text += decoder.decode(value, { stream: true });
  }
  await reader.cancel();
  return text;
}

/**
 * Fetches the page and searches it for the site id. The address was typed in by an admin,
 * still only public hosts over https are asked, also after a redirect.
 */
export async function checkCode(
  site: { site_id: string; domains: readonly string[]; path: string },
  deps: SiteCheckDeps,
): Promise<CodeCheck> {
  const domain = site.domains[0];
  if (!domain) return { state: "unreachable", status: null };
  let url = new URL(site.path, `https://${domain}`);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!hostAllowed(url.hostname, site.domains)) return { state: "moved", host: url.hostname };
      if (url.protocol !== "https:" || url.port || !normalizeDomain(url.hostname)) break;
      const addresses = await deps.resolve(url.hostname);
      if (addresses.length === 0 || addresses.some(isPrivateAddress)) break;

      const res = await deps.fetch(url.href, {
        redirect: "manual",
        cache: "no-store",
        signal,
        headers: { "user-agent": "AdovationPortalCheck/1.0", accept: "text/html" },
      });
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        url = new URL(location, url);
        // Plain http usually only leads back to https.
        if (url.protocol === "http:") url.protocol = "https:";
        continue;
      }
      if (!res.ok) return { state: "unreachable", status: res.status };
      return { state: (await readLimited(res)).includes(site.site_id) ? "found" : "missing" };
    }
  } catch {
    // Unknown host, no answer in time, broken certificate: all the same to the admin.
  }
  return { state: "unreachable", status: null };
}
