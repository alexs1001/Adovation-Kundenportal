import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { sendMail } = await import("./resend");

const mail = { to: ["kunde@example.de"], subject: "Betreff", text: "Text", html: "<p>Text</p>" };

function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers });
}

describe("sendMail", () => {
  it("sends once and returns the Resend id", async () => {
    const fetchImpl = vi.fn(async () => reply(200, { id: "abc" }));
    const id = await sendMail({ ...mail, bcc: [], idempotencyKey: "k1" }, "re_test", "A <a@b.de>", {
      fetchImpl,
    });
    expect(id).toBe("abc");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers["idempotency-key"]).toBe("k1");
    const sent = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(sent.from).toBe("A <a@b.de>");
    expect(sent).not.toHaveProperty("bcc");
  });

  it("retries a rate limit and honours Retry-After", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply(429, { name: "rate_limit_exceeded" }, { "retry-after": "1" }))
      .mockResolvedValueOnce(reply(200, { id: "ok" }));
    const sleep = vi.fn(async () => {});
    await expect(sendMail(mail, "re_test", undefined, { fetchImpl, sleep })).resolves.toBe("ok");
    expect(sleep).toHaveBeenCalledWith(1000);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("gives up after three attempts on server errors", async () => {
    const fetchImpl = vi.fn(async () => reply(503, { message: "unavailable" }));
    const sleep = vi.fn(async () => {});
    await expect(sendMail(mail, "re_test", undefined, { fetchImpl, sleep })).rejects.toThrow(
      "Resend responded 503",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenNthCalledWith(1, 500);
    expect(sleep).toHaveBeenNthCalledWith(2, 1000);
  });

  it("does not retry client errors such as an unverified domain", async () => {
    const fetchImpl = vi.fn(async () => reply(403, { message: "domain not verified" }));
    await expect(sendMail(mail, "re_test", undefined, { fetchImpl, sleep: async () => {} })).rejects.toThrow(
      "Resend responded 403",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
