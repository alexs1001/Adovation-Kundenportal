import { describe, expect, it, vi } from "vitest";
import { FILE_MAX } from "./chat";
import { sendChatMessage, type SendDeps } from "./send";

const makeDeps = (extra: Partial<SendDeps> = {}) => ({
  canWrite: vi.fn(async () => true),
  newKey: () => "key-1",
  upload: vi.fn(async () => {}),
  removeFile: vi.fn(async () => {}),
  insert: vi.fn(async () => "ok" as const),
  log: vi.fn(),
  ...extra,
});
const input = { id: "m1", channelId: "c1", body: " Hallo ", replyTo: null, file: null };
const pdf = { name: "Angebot.pdf", bytes: new TextEncoder().encode("%PDF-1.7 …") };

describe("sendChatMessage", () => {
  it("stores the trimmed text", async () => {
    const deps = makeDeps();
    expect(await sendChatMessage(deps, input)).toEqual({ ok: true, sent: true });
    expect(deps.insert).toHaveBeenCalledWith({
      id: "m1",
      channelId: "c1",
      body: "Hallo",
      replyTo: null,
      file: null,
    });
    expect(deps.upload).not.toHaveBeenCalled();
  });

  it("refuses empty and overlong messages", async () => {
    const deps = makeDeps();
    expect(await sendChatMessage(deps, { ...input, body: " \n " })).toMatchObject({ status: 422 });
    expect(await sendChatMessage(deps, { ...input, body: "x".repeat(4001) })).toMatchObject({ status: 422 });
    expect(deps.insert).not.toHaveBeenCalled();
  });

  it("uploads a file under its own key, a text is not needed", async () => {
    const deps = makeDeps();
    expect(await sendChatMessage(deps, { ...input, body: "", file: pdf })).toMatchObject({ ok: true });
    const file = { key: "key-1", name: "Angebot.pdf", type: "application/pdf", size: pdf.bytes.length };
    expect(deps.upload).toHaveBeenCalledWith("c1", file, pdf.bytes);
    expect(deps.insert).toHaveBeenCalledWith(expect.objectContaining({ body: "", file }));
  });

  it("uploads nothing that is not allowed", async () => {
    const deps = makeDeps();
    const send = (file: { name: string; bytes: Uint8Array }) => sendChatMessage(deps, { ...input, file });
    expect(await send({ name: "a.pdf", bytes: new Uint8Array(FILE_MAX + 1) })).toMatchObject({ status: 413 });
    expect(await send({ name: "a.png", bytes: new TextEncoder().encode("<script>") })).toMatchObject({
      status: 415,
    });
    const stranger = makeDeps({ canWrite: async () => false });
    expect(await sendChatMessage(stranger, { ...input, file: pdf })).toMatchObject({ status: 403 });
    expect(deps.upload).not.toHaveBeenCalled();
    expect(stranger.upload).not.toHaveBeenCalled();
  });

  it("removes the upload if the message was not stored", async () => {
    const outcomes = [
      [async () => "duplicate" as const, { ok: true, sent: false }],
      [async () => "rate_limited" as const, { ok: false, status: 429 }],
      [async () => Promise.reject(new Error("boom")), { ok: false, status: 500 }],
    ] as const;
    for (const [insert, expected] of outcomes) {
      const deps = makeDeps({ insert });
      expect(await sendChatMessage(deps, { ...input, file: pdf })).toMatchObject(expected);
      expect(deps.removeFile).toHaveBeenCalledWith("c1", "key-1");
    }
  });

  it("does not store a message whose file could not be uploaded", async () => {
    const deps = makeDeps({ upload: async () => Promise.reject(new Error("down")) });
    expect(await sendChatMessage(deps, { ...input, file: pdf })).toMatchObject({ status: 502 });
    expect(deps.insert).not.toHaveBeenCalled();
  });
});
