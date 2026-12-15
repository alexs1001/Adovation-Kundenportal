// Landing page server route: POST /api/lead
// Receives the form from the browser and forwards it to the Adovation portal.
// The portal API key only ever lives here, on the server.

const PORTAL_TIMEOUT_MS = 8000;

type Json = Record<string, unknown>;

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

async function forwardToPortal(payload: Json, visitorIp: string | null): Promise<Response> {
  return fetch(`${env("PORTAL_URL")}/api/leads`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env("PORTAL_API_KEY")}`,
      "content-type": "application/json",
      ...(visitorIp ? { "x-lead-client-ip": visitorIp } : {}),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(PORTAL_TIMEOUT_MS),
    cache: "no-store",
  });
}

const escape = (v: string) =>
  v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Last resort so no lead is ever lost: mail the raw lead to Adovation. */
async function sendFallbackMail(payload: Json, reason: string): Promise<boolean> {
  try {
    const text = `Das Portal hat den Lead nicht angenommen (${reason}).\nBitte manuell weiterleiten und im Portal nachtragen.\n\n${JSON.stringify(payload, null, 2)}`;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env("RESEND_API_KEY")}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: env("LEAD_FALLBACK_FROM"),
        to: [env("LEAD_FALLBACK_EMAIL")],
        subject: "NOTFALL: Lead konnte nicht ans Portal übertragen werden",
        text,
        html: `<pre style="font-family:ui-monospace,monospace">${escape(text)}</pre>`,
      }),
      signal: AbortSignal.timeout(PORTAL_TIMEOUT_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : undefined);

export async function POST(request: Request) {
  let body: Json;
  try {
    body = (await request.json()) as Json;
  } catch {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const meta = (typeof body.meta === "object" && body.meta ? body.meta : {}) as Json;
  const payload: Json = {
    name: str(body.name, 200),
    phone: str(body.phone, 50),
    email: str(body.email, 254),
    postal_code: str(body.postal_code, 10),
    fields: typeof body.fields === "object" && body.fields ? body.fields : {},
    meta: {
      landing_page: str(meta.landing_page, 2000),
      campaign: str(meta.campaign, 200),
      utm_source: str(meta.utm_source, 200),
      utm_medium: str(meta.utm_medium, 200),
      utm_campaign: str(meta.utm_campaign, 200),
      utm_term: str(meta.utm_term, 200),
      utm_content: str(meta.utm_content, 200),
      gclid: str(meta.gclid, 300),
      // Generated in the browser once per submission, so retries are idempotent.
      external_id: str(meta.external_id, 100),
    },
    website: str(body.website, 500) ?? "",
  };

  const visitorIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;

  let failure: string;
  try {
    const res = await forwardToPortal(payload, visitorIp);
    if (res.ok) return Response.json({ ok: true });
    if (res.status === 422) {
      // Validation errors: show them in the form, nothing is lost.
      const data = (await res.json().catch(() => ({}))) as { errors?: Record<string, string> };
      return Response.json({ ok: false, errors: data.errors ?? {} }, { status: 422 });
    }
    failure = `HTTP ${res.status}`;
  } catch (error) {
    failure = error instanceof Error ? error.name : "network_error";
  }

  // Portal unreachable or failing: the lead goes out by mail instead.
  if (await sendFallbackMail(payload, failure)) {
    return Response.json({ ok: true, fallback: true });
  }
  return Response.json({ ok: false, error: "unavailable" }, { status: 502 });
}
