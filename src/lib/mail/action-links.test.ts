import { describe, expect, it } from "vitest";
import { actionLinksFor, createActionToken, verifyActionToken, type ActionPayload } from "./action-links";

const secret = "test-secret-with-enough-length-0123456789";
const now = new Date("2026-12-16T10:00:00Z");
const payload: ActionPayload = {
  leadId: "20000000-0000-4000-a000-0000000000a1",
  status: "contacted",
  fromStatus: "new",
  expires: Math.floor(now.getTime() / 1000) + 60,
};

describe("action tokens", () => {
  it("round-trips a payload", () => {
    expect(verifyActionToken(createActionToken(payload, secret), secret, now)).toEqual(payload);
  });

  it("rejects a token signed with another secret", () => {
    expect(
      verifyActionToken(createActionToken(payload, "other-secret-0123456789abcdef"), secret, now),
    ).toBeNull();
  });

  it("rejects a tampered payload", () => {
    const token = createActionToken(payload, secret);
    const forged = createActionToken({ ...payload, status: "lost" }, secret).split(".")[0];
    expect(verifyActionToken(`${forged}.${token.split(".")[1]}`, secret, now)).toBeNull();
  });

  it("rejects expired tokens", () => {
    const token = createActionToken(payload, secret);
    expect(verifyActionToken(token, secret, new Date(now.getTime() + 61_000))).toBeNull();
  });

  it("rejects garbage", () => {
    for (const t of ["", "abc", "a.b.c", "....", "x".repeat(500)]) {
      expect(verifyActionToken(t, secret, now)).toBeNull();
    }
  });

  it("rejects statuses that links may not set", () => {
    const won = createActionToken({ ...payload, status: "won" as never }, secret);
    expect(verifyActionToken(won, secret, now)).toBeNull();
  });
});

describe("actionLinksFor", () => {
  it("builds links for the other statuses, valid for 30 days", () => {
    const links = actionLinksFor(
      { id: payload.leadId, status: "new" },
      "https://portal.example/",
      secret,
      now,
    );
    expect(links.map((l) => l.label)).toEqual(["Kontaktiert", "Termin vereinbart", "Kein Interesse"]);
    const token = links[0].url.replace("https://portal.example/l/", "");
    const parsed = verifyActionToken(token, secret, now);
    expect(parsed).toMatchObject({ leadId: payload.leadId, status: "contacted", fromStatus: "new" });
    expect(parsed!.expires - now.getTime() / 1000).toBe(30 * 86_400);
  });

  it("leaves out the status the lead already has", () => {
    const links = actionLinksFor({ id: payload.leadId, status: "contacted" }, "https://p", secret, now);
    expect(links.map((l) => l.label)).toEqual(["Termin vereinbart", "Kein Interesse"]);
  });
});
