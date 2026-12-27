import { createECDH, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generateRequestDetails } from "web-push";
import { derivePushKeys } from "./keys";
import { newLeadMessage, pushNewLead, pushPayload, type PushDeps, type PushTarget } from "./notify";
import { deviceName, isPushServiceUrl, subscriptionSchema } from "./subscription";

const APP = "https://portal.example";
const SECRET = "test-secret-with-at-least-32-characters";

function browserKeys() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { p256dh: ecdh.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") };
}

const target = (id: string, extra: Partial<PushTarget> = {}): PushTarget => ({
  id,
  endpoint: `https://web.push.apple.com/${id}`,
  ...browserKeys(),
  admin: false,
  ...extra,
});

const lead = {
  id: "lead-1",
  name: "Max Muster",
  postal_code: "63128",
  fields: { problem: "Feuchter Keller" },
};

describe("derivePushKeys", () => {
  it("is stable per secret and differs between secrets", () => {
    expect(derivePushKeys(SECRET)).toEqual(derivePushKeys(SECRET));
    expect(derivePushKeys(SECRET).publicKey).not.toBe(derivePushKeys(`${SECRET}x`).publicKey);
  });

  it("yields keys the push library accepts for signing and encrypting", () => {
    const { p256dh, auth, endpoint } = target("a");
    const details = generateRequestDetails({ endpoint, keys: { p256dh, auth } }, "hello", {
      vapidDetails: { subject: APP, ...derivePushKeys(SECRET) },
    });
    expect(details.headers.Authorization).toContain(`k=${derivePushKeys(SECRET).publicKey}`);
  });
});

describe("subscriptions", () => {
  it.each([
    "https://web.push.apple.com/abc",
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
  ])("accepts %s", (url) => expect(isPushServiceUrl(url)).toBe(true));

  it.each([
    "http://web.push.apple.com/abc",
    "https://evil.example/abc",
    "https://push.apple.com.evil.example/",
    "https://evilpush.apple.com/",
    "https://web.push.apple.com:8443/abc",
    "https://user@web.push.apple.com/abc",
    "https://169.254.169.254/latest",
    "not a url",
  ])("rejects %s", (url) => expect(isPushServiceUrl(url)).toBe(false));

  it("validates the browser's subscription", () => {
    const { endpoint, p256dh, auth } = target("a");
    expect(
      subscriptionSchema.safeParse({ endpoint, expirationTime: null, keys: { p256dh, auth } }).success,
    ).toBe(true);
    expect(subscriptionSchema.safeParse({ endpoint, keys: { p256dh: "x", auth } }).success).toBe(false);
    expect(subscriptionSchema.safeParse(null).success).toBe(false);
  });

  it("names devices", () => {
    expect(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)")).toBe("iPhone");
    expect(deviceName("Mozilla/5.0 (Linux; Android 16; Pixel 9) Chrome/140 Mobile Safari")).toBe(
      "Android-Handy",
    );
    expect(deviceName("")).toBe("Anderes Gerät");
  });
});

describe("newLeadMessage", () => {
  it("shows name, postal code and problem and links to the lead", () => {
    expect(newLeadMessage(lead, `${APP}/`, null)).toEqual({
      title: "Neuer Lead: Max Muster",
      body: "PLZ 63128 · Feuchter Keller",
      url: `${APP}/leads/lead-1`,
      tag: "lead-lead-1",
    });
  });

  it("names the client for admins", () => {
    expect(newLeadMessage(lead, APP, "Abdichtung GmbH").body).toBe(
      "Abdichtung GmbH · PLZ 63128 · Feuchter Keller",
    );
  });

  it("copes with missing and overlong values", () => {
    const empty = newLeadMessage({ id: "x", name: " ", postal_code: null, fields: {} }, APP, null);
    expect(empty.title).toBe("Neuer Lead");
    expect(empty.body).toBe("Jetzt ansehen und zurückrufen.");
    const long = newLeadMessage(
      { ...lead, name: "a".repeat(200), fields: { problem: "b\n".repeat(500) } },
      APP,
      null,
    );
    expect(long.title.length).toBeLessThanOrEqual(75);
    expect(long.body.length).toBeLessThanOrEqual(160);
  });
});

function makeDeps(targets: PushTarget[], results: Record<string, "sent" | "gone" | Error> = {}) {
  const sent: { id: string; body: string }[] = [];
  const removed: string[] = [];
  const logs: { event: string; data: Record<string, unknown> }[] = [];
  const deps: PushDeps = {
    async loadTargets() {
      return targets;
    },
    async send(t, payload) {
      const result = results[t.id] ?? "sent";
      if (result instanceof Error) throw result;
      if (result === "sent") sent.push({ id: t.id, body: JSON.parse(payload).notification.body });
      return result;
    },
    async removeTargets(ids) {
      removed.push(...ids);
    },
    log(event, data) {
      logs.push({ event, data });
    },
  };
  return { deps, sent, removed, logs };
}

describe("pushNewLead", () => {
  const client = { id: "c1", name: "Abdichtung GmbH" };

  it("sends to every device and names the client only for admins", async () => {
    const ctx = makeDeps([target("user"), target("admin", { admin: true })]);
    await pushNewLead(lead, client, APP, ctx.deps);
    expect(ctx.sent).toEqual([
      { id: "user", body: "PLZ 63128 · Feuchter Keller" },
      { id: "admin", body: "Abdichtung GmbH · PLZ 63128 · Feuchter Keller" },
    ]);
  });

  it("removes devices that are gone, keeps the ones that failed for now", async () => {
    const ctx = makeDeps([target("ok"), target("old"), target("down")], {
      old: "gone",
      down: new Error("Push service responded 503"),
    });
    await pushNewLead(lead, client, APP, ctx.deps);
    expect(ctx.sent.map((s) => s.id)).toEqual(["ok"]);
    expect(ctx.removed).toEqual(["old"]);
    expect(ctx.logs.find((l) => l.event === "push_sent")?.data).toMatchObject({
      sent: 1,
      gone: 1,
      failed: 1,
    });
  });

  it("never calls a host that is not a push service", async () => {
    const ctx = makeDeps([target("bad", { endpoint: "https://internal.example/" })]);
    await pushNewLead(lead, client, APP, ctx.deps);
    expect(ctx.sent).toEqual([]);
    expect(ctx.removed).toEqual(["bad"]);
  });

  it("logs no contact details", async () => {
    const ctx = makeDeps([target("a")], { a: new Error("x") });
    await pushNewLead(lead, client, APP, ctx.deps);
    expect(JSON.stringify(ctx.logs)).not.toMatch(/Muster|63128/);
  });
});

describe("pushPayload", () => {
  it("uses the declarative format iPhones can show on their own", () => {
    const payload = JSON.parse(pushPayload(newLeadMessage(lead, APP, null)));
    expect(payload.web_push).toBe(8030);
    expect(payload.notification).toMatchObject({
      title: "Neuer Lead: Max Muster",
      navigate: `${APP}/leads/lead-1`,
    });
  });
});
