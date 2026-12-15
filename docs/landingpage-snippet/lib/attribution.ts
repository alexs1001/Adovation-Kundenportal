// Stores where the visitor came from (UTM parameters, gclid) for the session,
// so it is still known when the form is submitted on a later page.

const KEY = "adv_attribution";
const PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid"] as const;

export type Attribution = Partial<Record<(typeof PARAMS)[number] | "landing_page", string>>;

export function captureAttribution(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const found: Attribution = {};
  for (const p of PARAMS) {
    const v = url.searchParams.get(p);
    if (v) found[p] = v.slice(0, 300);
  }
  const existing = readAttribution();
  // Keep the first landing page; newer ad parameters win.
  const next: Attribution = {
    landing_page: existing.landing_page ?? `${url.origin}${url.pathname}`,
    ...existing,
    ...found,
  };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage blocked: attribution is optional.
  }
}

export function readAttribution(): Attribution {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Attribution;
  } catch {
    return {};
  }
}
