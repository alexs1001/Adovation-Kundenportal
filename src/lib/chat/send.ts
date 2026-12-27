import { BODY_MAX, FILE_MAX, cleanFileName, detectFileType } from "./chat";

/** Sending a message with an optional file. I/O comes in as deps (send-deps.ts), like leads/ingest.ts. */

export interface ChatFileMeta {
  key: string;
  name: string;
  type: string;
  size: number;
}

export interface SendDeps {
  /** True if the user may write in the channel. Asked before anything is uploaded. */
  canWrite(channelId: string): Promise<boolean>;
  newKey(): string;
  upload(channelId: string, file: ChatFileMeta, bytes: Uint8Array): Promise<void>;
  removeFile(channelId: string, key: string): Promise<void>;
  /** Stores the message as the logged-in user. "duplicate" if this id was sent before. */
  insert(message: {
    id: string;
    channelId: string;
    body: string;
    replyTo: string | null;
    file: ChatFileMeta | null;
  }): Promise<"ok" | "duplicate" | "rate_limited" | "refused">;
  log(event: string, data: Record<string, string | number | null>): void;
}

export interface SendInput {
  id: string;
  channelId: string;
  body: string;
  replyTo: string | null;
  file: { name: string; bytes: Uint8Array } | null;
}

export type SendResult = { ok: true; sent: boolean } | { ok: false; status: number; error: string };

const fail = (status: number, error: string): SendResult => ({ ok: false, status, error });

export async function sendChatMessage(deps: SendDeps, input: SendInput): Promise<SendResult> {
  const body = input.body.trim();
  if (!body && !input.file) return fail(422, "Die Nachricht ist leer.");
  if (body.length > BODY_MAX) return fail(422, `Höchstens ${BODY_MAX} Zeichen pro Nachricht.`);

  let file: ChatFileMeta | null = null;
  if (input.file) {
    const { bytes, name } = input.file;
    if (bytes.length > FILE_MAX) return fail(413, "Die Datei ist zu groß. Möglich sind bis zu 4 MB.");
    const type = detectFileType(bytes, name);
    if (!type) return fail(415, "Möglich sind Bilder, PDF, Word (.docx) und Excel (.xlsx).");
    file = { key: deps.newKey(), name: cleanFileName(name), type, size: bytes.length };
  }

  if (!(await deps.canWrite(input.channelId)))
    return fail(403, "In diesem Kanal können Sie nicht schreiben.");

  if (file) {
    try {
      await deps.upload(input.channelId, file, input.file!.bytes);
    } catch (error) {
      deps.log("chat_upload_failed", { error: String(error).slice(0, 200) });
      return fail(502, "Die Datei konnte nicht hochgeladen werden. Bitte erneut versuchen.");
    }
  }

  let result: Awaited<ReturnType<SendDeps["insert"]>> | "failed";
  try {
    result = await deps.insert({
      id: input.id,
      channelId: input.channelId,
      body,
      replyTo: input.replyTo,
      file,
    });
  } catch (error) {
    deps.log("chat_send_failed", { error: String(error).slice(0, 200) });
    result = "failed";
  }
  if (result !== "ok" && file) {
    // Nothing refers to this upload.
    await deps
      .removeFile(input.channelId, file.key)
      .catch((error) => deps.log("chat_file_left_behind", { error: String(error).slice(0, 200) }));
  }
  switch (result) {
    case "ok":
      return { ok: true, sent: true };
    case "duplicate":
      return { ok: true, sent: false };
    case "rate_limited":
      return fail(429, "Zu viele Nachrichten in kurzer Zeit. Bitte einen Moment warten.");
    case "refused":
      return fail(403, "Die Nachricht konnte nicht gesendet werden.");
    default:
      return fail(500, "Die Nachricht konnte nicht gesendet werden. Bitte erneut versuchen.");
  }
}
