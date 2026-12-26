import { describe, expect, it } from "vitest";
import {
  cleanPath,
  handleTrack,
  handleTrackPreflight,
  isBot,
  MAX_TRACK_BODY_BYTES,
  referrerHost,
  TRACK_RATE_LIMIT,
  visitorHash,
  type NewPageEvent,
  type TrackDeps,
} from "./track";

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";
const PHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";

function makeDeps(salt = "salt-day-1") {
  const events: NewPageEvent[] = [];
  const logs: string[] = [];
  const hits = new Map<string, number>();
  const deps: TrackDeps = {
    async findSite(siteId) {
      if (siteId === "elastic-abc123") {
        return {
          id: "site-uuid-1",
          domains: ["www.elastic.example"],
          landingPages: [
            { id: "lp-keller", siteId: "lp-1", path: "/keller", domains: ["elastic.example"] },
            { id: "lp-schimmel", siteId: "lp-2", path: "/keller/schimmel", domains: ["elastic.example"] },
            { id: "lp-other", siteId: "lp-3", path: "/dach", domains: ["other.example"] },
          ],
        };
      }
      if (siteId === "nodomain-abc123") return { id: "site-uuid-2", domains: [], landingPages: [] };
      return null;
    },
    async isKnownHost(host) {
      return host === "elastic.example";
    },
    async dailySalt() {
      return salt;
    },
    async hitRateLimit(key, limit) {
      const n = (hits.get(key) ?? 0) + 1;
      hits.set(key, n);
      return n <= limit;
    },
    async insertEvent(event) {
      events.push(event);
    },
    log(event) {
      logs.push(event);
    },
  };
  return { deps, events, logs };
}

function track(
  body: unknown,
  {
    origin = "https://www.elastic.example",
    ua = BROWSER_UA,
    ip = "203.0.113.7",
    contentType = "text/plain;charset=UTF-8",
  }: { origin?: string | null; ua?: string | null; ip?: string; contentType?: string } = {},
) {
  const headers = new Headers({ "content-type": contentType, "x-forwarded-for": `${ip}, 10.0.0.1` });
  if (origin) headers.set("origin", origin);
  if (ua) headers.set("user-agent", ua);
  return new Request("https://portal.example/api/track", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const valid = {
  site_id: "elastic-abc123",
  event: "page_view",
  step: "/",
  path: "/?gclid=secret#top",
  referrer: "https://www.google.com/search?q=elastic",
  utm_source: "Google",
  utm_medium: "CPC",
  utm_campaign: "Brand",
  utm_content: "variante-b",
  device: "desktop",
  timestamp: 1_766_000_000_000,
};

describe("POST /api/track", () => {
  it("stores a valid event without IP, with a hashed visitor and CORS for the site's origin", async () => {
    const { deps, events } = makeDeps();
    const res = await handleTrack(track(valid), deps);
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("https://www.elastic.example");
    expect(events).toHaveLength(1);
    const e = events[0]!;
    expect(e).toMatchObject({
      site_id: "site-uuid-1",
      event: "page_view",
      step: "/",
      path: "/",
      referrer_host: "google.com",
      utm_source: "google",
      utm_medium: "cpc",
      utm_campaign: "Brand",
      utm_content: "variante-b",
      device: "desktop",
    });
    expect(e.visitor_hash).toBe(visitorHash("203.0.113.7", BROWSER_UA, "salt-day-1", "elastic-abc123"));
    expect(JSON.stringify(e)).not.toContain("203.0.113.7");
  });

  it("counts a landing page below the website's address only for its campaign", async () => {
    const { deps, events } = makeDeps();
    for (const path of ["/keller", "/keller/danke", "/keller/schimmel/", "/kellerbar", "/dach", "/"]) {
      await handleTrack(track({ ...valid, path }), deps);
    }
    expect(events.map((e) => e.site_id)).toEqual([
      "lp-keller",
      "lp-keller",
      "lp-schimmel",
      "site-uuid-1",
      "site-uuid-1",
      "site-uuid-1",
    ]);
    // Same visitor, but not to be linked across the two areas.
    expect(events[0]!.visitor_hash).not.toBe(events[3]!.visitor_hash);
    expect(events[0]!.visitor_hash).toBe(events[1]!.visitor_hash);
  });

  it("accepts application/json and the bare domain for a www. entry", async () => {
    const { deps, events } = makeDeps();
    const res = await handleTrack(
      track(valid, { origin: "https://elastic.example", contentType: "application/json" }),
      deps,
    );
    expect(res.status).toBe(204);
    expect(events).toHaveLength(1);
  });

  it("gives the same visitor the same hash on one day and a different one with a new salt", async () => {
    const day1 = makeDeps("salt-1");
    await handleTrack(track(valid), day1.deps);
    await handleTrack(track({ ...valid, event: "step_view", step: "Demo-Anfrage" }), day1.deps);
    const day2 = makeDeps("salt-2");
    await handleTrack(track(valid), day2.deps);
    expect(day1.events[0]!.visitor_hash).toBe(day1.events[1]!.visitor_hash);
    expect(day2.events[0]!.visitor_hash).not.toBe(day1.events[0]!.visitor_hash);
  });

  it("rejects unknown sites, foreign origins, missing origins and sites without domains", async () => {
    const { deps, events, logs } = makeDeps();
    expect((await handleTrack(track({ ...valid, site_id: "unknown-site" }), deps)).status).toBe(404);
    const foreign = await handleTrack(track(valid, { origin: "https://evil.example" }), deps);
    expect(foreign.status).toBe(403);
    expect(foreign.headers.get("access-control-allow-origin")).toBeNull();
    expect((await handleTrack(track(valid, { origin: null }), deps)).status).toBe(403);
    expect(
      (await handleTrack(track(valid, { origin: "https://sub.www.elastic.example" }), deps)).status,
    ).toBe(403);
    expect(
      (
        await handleTrack(
          track({ ...valid, site_id: "nodomain-abc123" }, { origin: "https://www.elastic.example" }),
          deps,
        )
      ).status,
    ).toBe(403);
    expect(events).toHaveLength(0);
    expect(logs).toContain("track_origin_rejected");
  });

  it("validates the payload", async () => {
    const { deps, events } = makeDeps();
    expect((await handleTrack(track("not json"), deps)).status).toBe(400);
    expect((await handleTrack(track({ ...valid, event: "purchase" }), deps)).status).toBe(400);
    expect((await handleTrack(track({ ...valid, site_id: "Bad Id!" }), deps)).status).toBe(400);
    expect((await handleTrack(track({ ...valid, device: "tv" }), deps)).status).toBe(400);
    expect(
      (await handleTrack(track(valid, { contentType: "application/x-www-form-urlencoded" }), deps)).status,
    ).toBe(415);
    expect((await handleTrack(track(`${"x".repeat(MAX_TRACK_BODY_BYTES + 1)}`), deps)).status).toBe(413);
    expect(events).toHaveLength(0);
  });

  it("cuts long values and accepts a minimal event, deriving the device from the user agent", async () => {
    const { deps, events } = makeDeps();
    const res = await handleTrack(
      track({ site_id: "elastic-abc123", event: "booking", step: "x".repeat(500) }, { ua: PHONE_UA }),
      deps,
    );
    expect(res.status).toBe(204);
    expect(events[0]).toMatchObject({
      event: "booking",
      device: "mobile",
      path: null,
      referrer_host: null,
      utm_source: null,
    });
    expect(events[0]!.step).toHaveLength(120);
  });

  it("silently drops bots and requests without user agent", async () => {
    const { deps, events } = makeDeps();
    const bot = await handleTrack(track(valid, { ua: "Mozilla/5.0 (compatible; Googlebot/2.1)" }), deps);
    expect(bot.status).toBe(204);
    expect((await handleTrack(track(valid, { ua: "HeadlessChrome/140" }), deps)).status).toBe(204);
    expect((await handleTrack(track(valid, { ua: null }), deps)).status).toBe(204);
    expect(events).toHaveLength(0);
  });

  it("rate-limits one visitor, not others", async () => {
    const { deps, events } = makeDeps();
    for (let i = 0; i < TRACK_RATE_LIMIT.perVisitor.limit; i++) {
      expect((await handleTrack(track(valid), deps)).status).toBe(204);
    }
    expect((await handleTrack(track(valid), deps)).status).toBe(429);
    expect((await handleTrack(track(valid, { ip: "198.51.100.1" }), deps)).status).toBe(204);
    expect(events).toHaveLength(TRACK_RATE_LIMIT.perVisitor.limit + 1);
  });
});

describe("OPTIONS /api/track", () => {
  const preflight = (origin: string) =>
    new Request("https://portal.example/api/track", { method: "OPTIONS", headers: { origin } });

  it("answers the preflight only for hosts some site allows", async () => {
    const { deps } = makeDeps();
    const ok = await handleTrackPreflight(preflight("https://www.elastic.example"), deps);
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-origin")).toBe("https://www.elastic.example");
    expect(ok.headers.get("access-control-allow-methods")).toContain("POST");
    const bad = await handleTrackPreflight(preflight("https://evil.example"), deps);
    expect(bad.status).toBe(403);
    expect(bad.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("helpers", () => {
  it("detects bots", () => {
    expect(isBot(BROWSER_UA)).toBe(false);
    expect(isBot(PHONE_UA)).toBe(false);
    for (const ua of [
      "curl/8.4",
      "python-requests/2.31",
      "AdsBot-Google",
      "Chrome-Lighthouse",
      "facebookexternalhit/1.1",
      "",
    ]) {
      expect(isBot(ua)).toBe(true);
    }
  });

  it("keeps only the path and only foreign referrer hosts", () => {
    expect(cleanPath("/demo-anfrage?email=a@b.de#x")).toBe("/demo-anfrage");
    expect(cleanPath("?x")).toBeNull();
    expect(referrerHost("https://www.google.de/url?q=1", "www.elastic.example")).toBe("google.de");
    expect(referrerHost("https://www.elastic.example/", "elastic.example")).toBeNull();
    expect(referrerHost("bing.com", "elastic.example")).toBe("bing.com");
    expect(referrerHost("::::", "elastic.example")).toBeNull();
  });
});
