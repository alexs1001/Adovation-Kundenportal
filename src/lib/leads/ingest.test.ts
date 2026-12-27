import { beforeEach, describe, expect, it } from "vitest";
import { generateApiKey } from "@/lib/api-keys";
import {
  handleLeadSubmission,
  MAX_BODY_BYTES,
  type IngestClient,
  type IngestDeps,
  type NewLead,
  type StoredLead,
} from "./ingest";

const key = generateApiKey();
const revoked = generateApiKey();

const client: IngestClient = {
  id: "client-a",
  slug: "abdichtung",
  name: "Abdichtung GmbH",
  notificationEmails: ["kunde@example.de"],
  fieldConfig: [
    { key: "gebaeudetyp", label: "Gebäudetyp", type: "text", required: false },
    { key: "eigentum", label: "Eigentumsverhältnis", type: "text", required: false },
    { key: "problem", label: "Problem", type: "text", required: false },
  ],
};

function makeDeps() {
  const leads: StoredLead[] = [];
  const notified: string[] = [];
  const warnings: string[] = [];
  const logs: { event: string; data: Record<string, unknown> }[] = [];
  const hits = new Map<string, number>();
  const pushed: string[] = [];
  let failNotify = false;
  let failPush = false;

  const deps: IngestDeps = {
    async findClientByKeyHash(hash) {
      return hash === key.hash ? { keyId: "key-1", siteId: "site-1", client } : null;
    },
    async touchApiKey() {},
    async findLeadIdByExternalId(clientId, externalId) {
      return leads.find((l) => l.client_id === clientId && l.external_id === externalId)?.id ?? null;
    },
    async insertLead(lead: NewLead) {
      if (
        lead.external_id &&
        leads.some((l) => l.client_id === lead.client_id && l.external_id === lead.external_id)
      ) {
        return null;
      }
      const stored = { ...lead, id: `lead-${leads.length + 1}`, created_at: new Date().toISOString() };
      leads.push(stored);
      return stored;
    },
    async hitRateLimit(k, limit) {
      const n = (hits.get(k) ?? 0) + 1;
      hits.set(k, n);
      return n <= limit;
    },
    async notifyClient(lead) {
      if (failNotify) throw new Error("smtp down");
      notified.push(lead.id);
    },
    async pushLead(lead) {
      if (failPush) throw new Error("push down");
      pushed.push(lead.id);
    },
    async warnAdmin(subject) {
      warnings.push(subject);
    },
    log(event, data) {
      logs.push({ event, data });
    },
  };
  return {
    deps,
    leads,
    notified,
    pushed,
    warnings,
    logs,
    failNotifications: () => {
      failNotify = true;
    },
    failPushes: () => {
      failPush = true;
    },
  };
}

function request(
  body: unknown,
  opts: { key?: string | null; headers?: Record<string, string>; raw?: string } = {},
) {
  const headers: Record<string, string> = { "content-type": "application/json", ...opts.headers };
  const k = opts.key === undefined ? key.plain : opts.key;
  if (k) headers.authorization = `Bearer ${k}`;
  return new Request("https://portal.test/api/leads", {
    method: "POST",
    headers,
    body: opts.raw ?? JSON.stringify(body),
  });
}

const validLead = {
  name: "Max Muster",
  phone: "0170 1234567",
  email: "max@example.de",
  postal_code: "63128",
  fields: {
    gebaeudetyp: "Einfamilienhaus",
    eigentum: "Eigentümer",
    problem: "Feuchter Keller",
    unbekannt: "x",
  },
  meta: { landing_page: "https://lp.example/keller", campaign: "keller", utm_source: "google", gclid: "abc" },
  website: "",
};

const baseLead: NewLead = {
  site_id: null,
  client_id: "client-a",
  name: null,
  phone: "0170 1234567",
  email: null,
  postal_code: null,
  fields: {},
  status: "new",
  landing_page: null,
  campaign: null,
  utm_source: null,
  utm_medium: null,
  utm_campaign: null,
  utm_term: null,
  utm_content: null,
  gclid: null,
  external_id: null,
  is_test: false,
};

let ctx: ReturnType<typeof makeDeps>;
beforeEach(() => {
  ctx = makeDeps();
});

describe("API key", () => {
  it("accepts a valid key and stores the lead with 201", async () => {
    const res = await handleLeadSubmission(request(validLead), ctx.deps);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: "lead-1" });
    expect(ctx.leads[0]).toMatchObject({
      client_id: "client-a",
      name: "Max Muster",
      status: "new",
      is_test: false,
      gclid: "abc",
      fields: { gebaeudetyp: "Einfamilienhaus", eigentum: "Eigentümer", problem: "Feuchter Keller" },
    });
    expect(ctx.leads[0]!.fields).not.toHaveProperty("unbekannt");
    expect(ctx.notified).toEqual(["lead-1"]);
  });

  it.each([
    ["missing", null],
    ["malformed", "not-a-key"],
    ["unknown or revoked", revoked.plain],
  ])("rejects a %s key with 401 and stores nothing", async (_, k) => {
    const res = await handleLeadSubmission(request(validLead, { key: k }), ctx.deps);
    expect(res.status).toBe(401);
    expect(ctx.leads).toHaveLength(0);
  });
});

describe("validation", () => {
  it("requires phone or email", async () => {
    const res = await handleLeadSubmission(request({ name: "Nur Name" }), ctx.deps);
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.errors.phone).toMatch(/Telefonnummer oder E-Mail/);
  });

  it("accepts email only", async () => {
    const res = await handleLeadSubmission(request({ email: "a@b.de" }), ctx.deps);
    expect(res.status).toBe(201);
  });

  it("returns clear errors for invalid values", async () => {
    const res = await handleLeadSubmission(
      request({ phone: "abc", email: "kein-mail", postal_code: "!" }),
      ctx.deps,
    );
    expect(res.status).toBe(422);
    const { errors } = await res.json();
    expect(Object.keys(errors).sort()).toEqual(["email", "phone", "postal_code"]);
  });

  it("enforces required extra fields from field_config", async () => {
    ctx.deps.findClientByKeyHash = async () => ({
      keyId: "key-1",
      siteId: null,
      client: {
        ...client,
        fieldConfig: [{ key: "problem", label: "Problem", type: "text", required: true }],
      },
    });
    const res = await handleLeadSubmission(request({ phone: "0170 1234567" }), ctx.deps);
    expect(res.status).toBe(422);
    expect((await res.json()).errors).toEqual({ "fields.problem": "Pflichtfeld fehlt" });
  });

  it("enforces length limits", async () => {
    const res = await handleLeadSubmission(request({ ...validLead, name: "x".repeat(201) }), ctx.deps);
    expect(res.status).toBe(422);
  });

  it("rejects invalid JSON, wrong content type and oversized bodies", async () => {
    expect((await handleLeadSubmission(request(null, { raw: "{nope" }), ctx.deps)).status).toBe(400);
    expect(
      (
        await handleLeadSubmission(
          request(validLead, { headers: { "content-type": "text/plain" } }),
          ctx.deps,
        )
      ).status,
    ).toBe(415);
    const huge = { ...validLead, fields: { problem: "x".repeat(MAX_BODY_BYTES) } };
    expect((await handleLeadSubmission(request(huge), ctx.deps)).status).toBe(413);
    expect(ctx.leads).toHaveLength(0);
  });
});

describe("duplicates", () => {
  it("returns the existing lead for a repeated external_id", async () => {
    const payload = { ...validLead, meta: { ...validLead.meta, external_id: "form-123" } };
    const first = await handleLeadSubmission(request(payload), ctx.deps);
    const second = await handleLeadSubmission(request(payload), ctx.deps);
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ id: "lead-1", duplicate: true });
    expect(ctx.leads).toHaveLength(1);
    expect(ctx.notified).toEqual(["lead-1"]);
  });

  it("answers a retried lead as duplicate even after the visitor rate limit is reached", async () => {
    const headers = { "x-lead-client-ip": "203.0.113.9" };
    const first = { ...validLead, meta: { external_id: "retry-1" } };
    await handleLeadSubmission(request(first, { headers }), ctx.deps);
    for (let i = 0; i < 5; i++) await handleLeadSubmission(request(validLead, { headers }), ctx.deps);
    // Without this, the landing page's retry got 429 and sent a second (fallback) copy of the lead.
    const retry = await handleLeadSubmission(request(first, { headers }), ctx.deps);
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual({ id: "lead-1", duplicate: true });
  });

  it("accepts null for fields and meta", async () => {
    const res = await handleLeadSubmission(
      request({ phone: "0170 1234567", fields: null, meta: null }),
      ctx.deps,
    );
    expect(res.status).toBe(201);
  });

  it("handles a parallel insert race", async () => {
    const payload = { ...validLead, meta: { external_id: "race" } };
    const originalFind = ctx.deps.findLeadIdByExternalId;
    let calls = 0;
    // First lookup misses (the other request has not committed yet).
    ctx.deps.findLeadIdByExternalId = async (c, e) => (calls++ === 0 ? null : originalFind(c, e));
    // The other request's lead is already stored.
    const other = await ctx.deps.insertLead({ ...baseLead, external_id: "race" });
    ctx.leads[0]!.id = "lead-other";
    expect(other).not.toBeNull();
    const res = await handleLeadSubmission(request(payload), ctx.deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "lead-other", duplicate: true });
  });
});

describe("spam protection", () => {
  it("stores honeypot submissions as invalid without sending mail", async () => {
    const res = await handleLeadSubmission(
      request({ ...validLead, website: "https://spam.example" }),
      ctx.deps,
    );
    expect(res.status).toBe(201);
    expect(ctx.leads[0]!.status).toBe("invalid");
    expect(ctx.notified).toHaveLength(0);
    expect(ctx.pushed).toHaveLength(0);
  });

  it("treats a non-string honeypot value as spam instead of a validation error", async () => {
    for (const website of [true, 1, { url: "x" }]) {
      const res = await handleLeadSubmission(request({ ...validLead, website }), ctx.deps);
      expect(res.status).toBe(201);
    }
    expect(ctx.leads.map((l) => l.status)).toEqual(["invalid", "invalid", "invalid"]);
    expect(ctx.notified).toHaveLength(0);
  });

  it("flags URLs in the name as invalid", async () => {
    await handleLeadSubmission(request({ ...validLead, name: "Buy now http://x.example" }), ctx.deps);
    expect(ctx.leads[0]!.status).toBe("invalid");
  });

  it("rate-limits per visitor IP", async () => {
    const headers = { "x-lead-client-ip": "203.0.113.7" };
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await handleLeadSubmission(request(validLead, { headers }), ctx.deps)).status);
    }
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);
    const other = await handleLeadSubmission(
      request(validLead, { headers: { "x-lead-client-ip": "198.51.100.1" } }),
      ctx.deps,
    );
    expect(other.status).toBe(201);
  });

  it("never logs contact data", async () => {
    await handleLeadSubmission(request(validLead), ctx.deps);
    const logged = JSON.stringify(ctx.logs);
    expect(logged).not.toContain("Max Muster");
    expect(logged).not.toContain("0170");
    expect(logged).not.toContain("max@example.de");
  });
});

describe("test leads", () => {
  it.each(["Test", "test lead", "TEST-123"])("marks %s as test and sends no mail", async (name) => {
    await handleLeadSubmission(request({ ...validLead, name }), ctx.deps);
    expect(ctx.leads[0]!.is_test).toBe(true);
    expect(ctx.notified).toHaveLength(0);
    expect(ctx.pushed).toHaveLength(0);
  });

  it.each(["Testa Müller", "Max Test"])("does not treat %s as test", async (name) => {
    await handleLeadSubmission(request({ ...validLead, name }), ctx.deps);
    expect(ctx.leads[0]!.is_test).toBe(false);
  });
});

describe("notification failures", () => {
  it("keeps the lead, answers 201 and warns the admin", async () => {
    ctx.failNotifications();
    const res = await handleLeadSubmission(request(validLead), ctx.deps);
    expect(res.status).toBe(201);
    expect(ctx.leads).toHaveLength(1);
    expect(ctx.warnings).toHaveLength(1);
    expect(ctx.logs.map((l) => l.event)).toContain("lead_notification_failed");
  });

  it("still pushes to phones when the mail fails", async () => {
    ctx.failNotifications();
    await handleLeadSubmission(request(validLead), ctx.deps);
    expect(ctx.pushed).toEqual(["lead-1"]);
  });

  it("only logs a failed push: lead and mail are unaffected", async () => {
    ctx.failPushes();
    const res = await handleLeadSubmission(request(validLead), ctx.deps);
    expect(res.status).toBe(201);
    expect(ctx.notified).toEqual(["lead-1"]);
    expect(ctx.warnings).toHaveLength(0);
    expect(ctx.logs.map((l) => l.event)).toContain("lead_push_failed");
  });
});
