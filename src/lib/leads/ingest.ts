import { hashApiKey, looksLikeApiKey, parseBearer } from "@/lib/api-keys";
import { parseFieldConfig, validateFields, type FieldConfig } from "@/lib/field-config";
import type { LeadStatus } from "@/lib/database.types";
import { issuesToErrors, isTestLead, leadPayloadSchema, spamSignals } from "./ingest-schema";
import { createHash } from "node:crypto";

export const MAX_BODY_BYTES = 32 * 1024;

export const RATE_LIMITS = {
  /** Per landing-page key. Generous; only stops floods. */
  perKey: { limit: 300, windowSeconds: 60 * 60 },
  /** Per visitor IP (forwarded by the landing page). */
  perVisitor: { limit: 5, windowSeconds: 10 * 60 },
} as const;

export interface IngestClient {
  id: string;
  slug: string;
  name: string;
  notificationEmails: string[];
  fieldConfig: FieldConfig;
}

export interface NewLead {
  client_id: string;
  /** Landing page or website the key belongs to; null for keys without one. */
  site_id: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  postal_code: string | null;
  fields: Record<string, string | number>;
  status: LeadStatus;
  landing_page: string | null;
  campaign: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  utm_content: string | null;
  gclid: string | null;
  external_id: string | null;
  is_test: boolean;
}

export interface StoredLead extends NewLead {
  id: string;
  created_at: string;
}

export interface IngestDeps {
  /** Active, non-revoked key for an active client, or null. */
  findClientByKeyHash(
    hash: string,
  ): Promise<{ keyId: string; siteId: string | null; client: IngestClient } | null>;
  touchApiKey(keyId: string): Promise<void>;
  findLeadIdByExternalId(clientId: string, externalId: string): Promise<string | null>;
  /** Returns null if (client_id, external_id) already exists. */
  insertLead(lead: NewLead): Promise<StoredLead | null>;
  /** true = allowed. */
  hitRateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean>;
  notifyClient(lead: StoredLead, client: IngestClient): Promise<void>;
  /** Push to phones; comes on top of the mail, so a failure is only logged. */
  pushLead(lead: StoredLead, client: IngestClient): Promise<void>;
  warnAdmin(subject: string, text: string): Promise<void>;
  log(event: string, data: Record<string, unknown>): void;
}

const json = (status: number, body: unknown, headers?: HeadersInit) =>
  Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });

const sha = (value: string) => createHash("sha256").update(value).digest("hex");

/** Visitor IP as forwarded by the landing page's server route. */
function visitorIp(request: Request): string | null {
  const raw = request.headers.get("x-lead-client-ip");
  if (!raw) return null;
  const ip = raw.split(",")[0]!.trim();
  return ip.length > 0 && ip.length <= 64 ? ip : null;
}

async function readBody(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return null;
  const body = await request.text();
  return Buffer.byteLength(body, "utf8") > MAX_BODY_BYTES ? null : body;
}

/**
 * POST /api/leads. See CLAUDE.md section 5.
 * Pure request handling; all I/O goes through `deps` so it can be tested.
 */
export async function handleLeadSubmission(request: Request, deps: IngestDeps): Promise<Response> {
  // 1. API key
  const key = parseBearer(request.headers.get("authorization"));
  if (!key || !looksLikeApiKey(key)) {
    return json(401, { error: "unauthorized" });
  }
  const match = await deps.findClientByKeyHash(hashApiKey(key));
  if (!match) {
    return json(401, { error: "unauthorized" });
  }
  const { client, keyId, siteId } = match;

  if (
    !(await deps.hitRateLimit(`key:${keyId}`, RATE_LIMITS.perKey.limit, RATE_LIMITS.perKey.windowSeconds))
  ) {
    deps.log("lead_rate_limited", { client: client.slug, scope: "key" });
    return json(429, { error: "rate_limited" }, { "retry-after": "60" });
  }

  // 2. Body + validation
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return json(415, { error: "unsupported_media_type" });
  }
  const body = await readBody(request);
  if (body === null) {
    return json(413, { error: "payload_too_large" });
  }
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return json(400, { error: "invalid_json" });
  }

  const parsed = leadPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    return json(422, { error: "validation_failed", errors: issuesToErrors(parsed.error) });
  }
  const payload = parsed.data;

  // 3. Duplicates (idempotent by external_id). Checked before the visitor
  // rate limit so a landing page can safely retry a lead it already sent.
  const externalId = payload.meta.external_id ?? null;
  if (externalId) {
    const existing = await deps.findLeadIdByExternalId(client.id, externalId);
    if (existing) {
      return json(200, { id: existing, duplicate: true });
    }
  }

  // 4. Per-visitor rate limit
  const ip = visitorIp(request);
  if (ip) {
    const allowed = await deps.hitRateLimit(
      `ip:${sha(`${client.id}:${ip}`)}`,
      RATE_LIMITS.perVisitor.limit,
      RATE_LIMITS.perVisitor.windowSeconds,
    );
    if (!allowed) {
      deps.log("lead_rate_limited", { client: client.slug, scope: "visitor" });
      return json(429, { error: "rate_limited" }, { "retry-after": "600" });
    }
  }

  // 5. Extra fields against the client's config
  const fieldResult = validateFields(client.fieldConfig, payload.fields);
  if (!fieldResult.ok) {
    return json(422, {
      error: "validation_failed",
      errors: Object.fromEntries(Object.entries(fieldResult.errors).map(([k, v]) => [`fields.${k}`, v])),
    });
  }

  // 6. Spam / test classification
  const signals = spamSignals(payload, fieldResult.values);
  const isTest = isTestLead(payload);
  const status: LeadStatus = signals.length > 0 ? "invalid" : "new";

  const lead: NewLead = {
    client_id: client.id,
    site_id: siteId,
    name: payload.name ?? null,
    phone: payload.phone ?? null,
    email: payload.email ?? null,
    postal_code: payload.postal_code ?? null,
    fields: fieldResult.values,
    status,
    landing_page: payload.meta.landing_page ?? null,
    campaign: payload.meta.campaign ?? null,
    utm_source: payload.meta.utm_source ?? null,
    utm_medium: payload.meta.utm_medium ?? null,
    utm_campaign: payload.meta.utm_campaign ?? null,
    utm_term: payload.meta.utm_term ?? null,
    utm_content: payload.meta.utm_content ?? null,
    gclid: payload.meta.gclid ?? null,
    external_id: externalId,
    is_test: isTest,
  };

  // 7. Store
  const stored = await deps.insertLead(lead);
  if (!stored) {
    // Lost a race against a parallel request with the same external_id.
    const existing = externalId ? await deps.findLeadIdByExternalId(client.id, externalId) : null;
    if (existing) return json(200, { id: existing, duplicate: true });
    throw new Error("Lead insert conflicted but no existing lead was found");
  }
  await deps.touchApiKey(keyId).catch(() => undefined);

  deps.log("lead_received", {
    lead: stored.id,
    client: client.slug,
    status,
    test: isTest,
    spam: signals,
  });

  // 8. Notify (never for spam or test leads). Failure must not lose the lead.
  if (status !== "invalid" && !isTest) {
    // Runs alongside the mail so neither waits for the other.
    const push = deps.pushLead(stored, client).catch((error: unknown) =>
      deps.log("lead_push_failed", {
        lead: stored.id,
        client: client.slug,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    try {
      await deps.notifyClient(stored, client);
    } catch (error) {
      deps.log("lead_notification_failed", {
        lead: stored.id,
        client: client.slug,
        error: error instanceof Error ? error.message : String(error),
      });
      await deps
        .warnAdmin(
          `Lead-Benachrichtigung fehlgeschlagen (${client.name})`,
          `Der Lead ${stored.id} für ${client.name} wurde gespeichert, aber die Benachrichtigungsmail konnte nicht gesendet werden. Bitte im Portal prüfen und den Kunden manuell informieren.`,
        )
        .catch((e: unknown) =>
          deps.log("admin_warning_failed", {
            lead: stored.id,
            error: e instanceof Error ? e.message : String(e),
          }),
        );
    }
    await push;
  }

  return json(201, { id: stored.id });
}

export function toIngestClient(row: {
  id: string;
  slug: string;
  name: string;
  notification_emails: string[];
  field_config: unknown;
}): IngestClient {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    notificationEmails: row.notification_emails,
    fieldConfig: parseFieldConfig(row.field_config),
  };
}
