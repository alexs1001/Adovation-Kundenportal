import { describe, expect, it, vi } from "vitest";
import {
  NOTIFY_AFTER_MS,
  notifyUnread,
  renderChatMail,
  type NotifiedMessage,
  type NotifyDeps,
} from "./notify";

const message: NotifiedMessage = {
  id: "m1",
  channelId: "c1",
  author: "Alex",
  side: "team",
  clientName: "Dach & Söhne",
  body: "Die <b>Seite</b> ist online.",
  fileName: null,
};
const makeDeps = ({
  send,
  ...extra
}: { send?: ReturnType<typeof vi.fn<NotifyDeps["send"]>> } & Partial<Pick<NotifyDeps, "claim">> = {}) => ({
  wait: vi.fn(async () => {}),
  claim: vi.fn(async () => [
    { userId: "u1", email: "a@example.de" },
    { userId: "u2", email: "b@example.de" },
  ]),
  loadMessage: vi.fn(async () => message),
  send: send ?? vi.fn<NotifyDeps["send"]>(async () => {}),
  release: vi.fn<NotifyDeps["release"]>(async () => {}),
  portalUrl: "https://portal.example/",
  log: vi.fn(),
  ...extra,
});

describe("notifyUnread", () => {
  it("waits first, then writes to everyone separately", async () => {
    const deps = makeDeps();
    await notifyUnread(deps, "m1");
    expect(deps.wait).toHaveBeenCalledWith(NOTIFY_AFTER_MS);
    expect(deps.send.mock.calls.map(([to, , key]) => [to, key])).toEqual([
      ["a@example.de", "chat-m1-u1"],
      ["b@example.de", "chat-m1-u2"],
    ]);
  });

  it("sends nothing once the message was read", async () => {
    const deps = makeDeps({ claim: async () => [] });
    await notifyUnread(deps, "m1");
    expect(deps.send).not.toHaveBeenCalled();
  });

  it("lets the next message try again after a failed mail and never throws", async () => {
    const send = vi.fn<NotifyDeps["send"]>(async (to) => {
      if (to.startsWith("a@")) throw new Error("429");
    });
    const deps = makeDeps({ send });
    await notifyUnread(deps, "m1");
    expect(send).toHaveBeenCalledTimes(2);
    expect(deps.release.mock.calls).toEqual([["c1", "u1"]]);
    await expect(
      notifyUnread(makeDeps({ claim: () => Promise.reject(new Error("down")) }), "m1"),
    ).resolves.toBeUndefined();
  });
});

describe("renderChatMail", () => {
  it("names the sender, links the chat and escapes the text", () => {
    const mail = renderChatMail(message, "https://portal.example/");
    expect(mail.subject).toBe("Neue Chat-Nachricht von Alex (Adovation)");
    expect(mail.text).toContain("https://portal.example/chat/c1");
    expect(mail.html).toContain("Die &lt;b&gt;Seite&lt;/b&gt; ist online.");
    expect(mail.html).not.toContain("<b>");
  });
  it("names the company to the team and does not repeat it", () => {
    expect(renderChatMail({ ...message, side: "client", author: "Julia Keller" }, "").subject).toBe(
      "Neue Chat-Nachricht von Julia Keller (Dach & Söhne)",
    );
    expect(renderChatMail({ ...message, side: "client", author: "Dach & Söhne" }, "").subject).toBe(
      "Neue Chat-Nachricht von Dach & Söhne",
    );
  });
});
