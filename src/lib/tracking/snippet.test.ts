import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const SNIPPET = fileURLToPath(new URL("../../../public/t.js", import.meta.url));

/** Runs public/t.js in a fake browser and records what it sends. */
function load({
  dataLayer,
  beacon = true,
  search = "?utm_source=google&utm_content=variante-b&gclid=x",
}: { dataLayer?: unknown[]; beacon?: boolean; search?: string } = {}) {
  const sent: { url: string; body: Record<string, unknown>; via: string }[] = [];
  const location = { pathname: "/", search };
  const listeners: Record<string, () => void> = {};
  const history = {
    pushState(_state: unknown, _title: string, path: string) {
      location.pathname = path;
    },
  };
  const window: Record<string, unknown> = {
    innerWidth: 1280,
    history,
    addEventListener: (type: string, fn: () => void) => (listeners[type] = fn),
  };
  if (dataLayer) window.dataLayer = dataLayer;
  const navigator = {
    userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/140",
    sendBeacon: beacon
      ? (url: string, body: string) => {
          sent.push({ url, body: JSON.parse(body), via: "beacon" });
          return true;
        }
      : undefined,
  };
  const context = {
    window,
    document: {
      currentScript: {
        src: "https://portal.adovation.de/t.js",
        getAttribute: (name: string) => (name === "data-site" ? "elastic-io-0123456789" : null),
      },
      referrer: "https://www.google.com/search?q=elastic",
    },
    navigator,
    location,
    URL,
    URLSearchParams,
    JSON,
    Date,
    fetch: (url: string, init: { body: string; keepalive: boolean }) => {
      sent.push({ url, body: JSON.parse(init.body), via: init.keepalive ? "fetch-keepalive" : "fetch" });
      return Promise.resolve();
    },
  };
  runInNewContext(readFileSync(SNIPPET, "utf8"), context);
  return { sent, window, history, location, listeners };
}

describe("tracking snippet t.js", () => {
  it("is smaller than 2 KB", () => {
    expect(statSync(SNIPPET).size).toBeLessThan(2048);
  });

  it("counts the page view with UTM values and only the referrer host", () => {
    const { sent } = load();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe("https://portal.adovation.de/api/track");
    expect(sent[0]!.body).toMatchObject({
      site_id: "elastic-io-0123456789",
      event: "page_view",
      step: "/",
      path: "/",
      referrer: "www.google.com",
      device: "desktop",
      utm_source: "google",
      utm_content: "variante-b",
    });
    expect(sent[0]!.body).not.toHaveProperty("gclid");
  });

  it("maps dataLayer events, also those pushed before the script loaded", () => {
    const dataLayer: unknown[] = [{ event: "page_step_view", page_name: "Landingpage" }, { event: "gtm.js" }];
    const { sent, window } = load({ dataLayer });
    const dl = window.dataLayer as unknown[] & { push: (...items: unknown[]) => number };
    dl.push({ event: "page_step_view", page_name: "Demo-Anfrage" });
    dl.push({ event: "lead_form_submit" }, { event: "calendly_termin_gebucht" }, "ignored", null);
    expect(sent.map((s) => [s.body.event, s.body.step])).toEqual([
      ["page_view", "/"],
      ["step_view", "Landingpage"],
      ["step_view", "Demo-Anfrage"],
      ["form_submit", "/"],
      ["booking", "/"],
    ]);
    // The original push still works.
    expect(dl).toHaveLength(7);
  });

  it("counts pages opened without a reload, but not mere changes of the query", () => {
    const { sent, history, location, listeners } = load();
    history.pushState({}, "", "/leistungen");
    history.pushState({}, "", "/leistungen");
    location.pathname = "/";
    listeners.popstate!();
    expect(sent.map((s) => [s.body.event, s.body.path])).toEqual([
      ["page_view", "/"],
      ["page_view", "/leistungen"],
      ["page_view", "/"],
    ]);
  });

  it("falls back to fetch keepalive without sendBeacon", () => {
    const { sent } = load({ beacon: false, search: "" });
    expect(sent[0]!.via).toBe("fetch-keepalive");
    expect(sent[0]!.body).not.toHaveProperty("utm_source");
  });
});
