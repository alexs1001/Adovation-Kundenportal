import { connection } from "next/server";
import { BRAND } from "@/lib/brand";
import { DEMO_COOKIE, demoCookieOptions, NEW_DEMO, serializeDemoState } from "@/lib/demo/mode";
import { OPENED_KEY } from "@/lib/opening/session";
import { publicEnv } from "@/lib/env";

/**
 * Entry to the demo, made for sending around: opens the portal with made-up data and
 * always starts from the beginning. A small page instead of a redirect, so messengers
 * find a title and a picture for their preview.
 */
export async function GET() {
  await connection();
  const base = publicEnv().NEXT_PUBLIC_APP_URL;
  const url = (path: string) => new URL(path, base).href;
  const title = `${BRAND.name}: das Kundenportal ansehen`;
  const description = "Klicken Sie sich durch die Demo mit Beispieldaten. Ohne Anmeldung.";

  const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<script>try{sessionStorage.removeItem("${OPENED_KEY}")}catch{}</script>
<meta http-equiv="refresh" content="0;url=/dashboard">
<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url("/demo")}">
<meta property="og:image" content="${url("/demo-preview.jpg")}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0e0d0c;font:16px system-ui,sans-serif}a{color:#6b6762}</style>
</head>
<body><a href="/dashboard">Demo wird geöffnet …</a></body>
</html>`;

  const cookie = [
    `${DEMO_COOKIE}=${serializeDemoState(NEW_DEMO)}`,
    `Path=${demoCookieOptions.path}`,
    `Max-Age=${demoCookieOptions.maxAge}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(demoCookieOptions.secure ? ["Secure"] : []),
  ].join("; ");
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "set-cookie": cookie,
    },
  });
}
