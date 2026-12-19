import { expect, test } from "@playwright/test";

// Seed site of "Abdichtung Muster GmbH"; its domains include "localhost".
const SITE = "abdichtung-muster-seed01";
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";

test("snippet is public and small", async ({ request }) => {
  const res = await request.get("/t.js", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("javascript");
  expect((await res.body()).byteLength).toBeLessThan(2048);
});

test("tracking endpoint accepts events from allowed origins only", async ({ request }) => {
  const send = (origin: string) =>
    request.post("/api/track", {
      headers: { origin, "content-type": "text/plain;charset=UTF-8", "user-agent": BROWSER_UA },
      data: JSON.stringify({ site_id: SITE, event: "page_view", step: "/", path: "/", device: "desktop" }),
    });

  const ok = await send("http://localhost:4000");
  expect(ok.status()).toBe(204);
  expect(ok.headers()["access-control-allow-origin"]).toBe("http://localhost:4000");

  expect((await send("https://evil.example")).status()).toBe(403);

  const preflight = await request.fetch("/api/track", {
    method: "OPTIONS",
    headers: { origin: "http://localhost:4000", "access-control-request-method": "POST" },
  });
  expect(preflight.status()).toBe(204);
});
