import { BRAND } from "@/lib/brand";
import type { ChatSide } from "@/lib/database.types";
import { escapeHtml } from "@/lib/mail/escape";
import type { RenderedMail } from "@/lib/mail/lead-notification";
import { previewText } from "./chat";

/** Mail about a chat message that nobody on the other side has read. */

/** Whoever has the chat open reads the message in this time and gets no mail. */
export const NOTIFY_AFTER_MS = 30_000;

export interface NotifiedMessage {
  id: string;
  channelId: string;
  author: string;
  side: ChatSide;
  clientName: string;
  body: string;
  fileName: string | null;
}

export function renderChatMail(message: NotifiedMessage, portalUrl: string): RenderedMail {
  const url = `${portalUrl.replace(/\/$/, "")}/chat/${encodeURIComponent(message.channelId)}`;
  // The company matters to the team, clients only ever hear from Adovation.
  const company = message.side === "team" ? "Adovation" : message.clientName;
  const from = message.author === company ? company : `${message.author} (${company})`;
  const quote = previewText({ body: message.body, fileName: message.fileName }, 400);
  const subject = `Neue Chat-Nachricht von ${from}`.replace(/\s+/g, " ");

  const text = [
    "Hallo,",
    "",
    `${from} hat Ihnen in ${BRAND.name} geschrieben:`,
    "",
    quote,
    "",
    `Im Chat antworten: ${url}`,
    "",
    "Bitte antworten Sie im Chat und nicht auf diese E-Mail. Solange Sie den Chat nicht öffnen, schicken wir zu weiteren Nachrichten höchstens eine E-Mail am Tag.",
    "",
    "Viele Grüße",
    "Ihr Adovation-Team",
  ].join("\n");

  const html = `<!doctype html>
<html lang="de">
<body style="margin:0;padding:24px;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1d1d1f;line-height:1.5;font-size:15px">
<p>Hallo,</p>
<p>${escapeHtml(from)} hat Ihnen in ${escapeHtml(BRAND.name)} geschrieben:</p>
<p style="margin:16px 0;padding:12px 16px;background:#f5f5f7;border-radius:10px">${escapeHtml(quote)}</p>
<p><a href="${escapeHtml(url)}" style="display:inline-block;background:#1d1d1f;color:#ffffff;padding:12px 20px;border-radius:10px;text-decoration:none">Im Chat antworten</a></p>
<p style="color:#6e6e73;font-size:13px">Bitte antworten Sie im Chat und nicht auf diese E-Mail. Solange Sie den Chat nicht öffnen, schicken wir zu weiteren Nachrichten höchstens eine E-Mail am Tag.</p>
<p>Viele Grüße<br>Ihr Adovation-Team</p>
</body>
</html>`;
  return { subject, text, html };
}

export interface NotifyDeps {
  wait(ms: number): Promise<void>;
  /** People who have not read the message and are due a mail; noted as notified (chat_claim_notifications). */
  claim(messageId: string): Promise<{ userId: string; email: string }[]>;
  loadMessage(messageId: string): Promise<NotifiedMessage | null>;
  send(to: string, mail: RenderedMail, idempotencyKey: string): Promise<void>;
  /** Takes the note back after a failed mail, so the next message tries again. */
  release(channelId: string, userId: string): Promise<void>;
  portalUrl: string;
  log(event: string, data: Record<string, string | number | null>): void;
}

export async function notifyUnread(deps: NotifyDeps, messageId: string): Promise<void> {
  try {
    await deps.wait(NOTIFY_AFTER_MS);
    const recipients = await deps.claim(messageId);
    if (recipients.length === 0) return;
    const message = await deps.loadMessage(messageId);
    if (!message) return;
    const mail = renderChatMail(message, deps.portalUrl);
    // One mail each: nobody sees who else gets it.
    for (const { userId, email } of recipients) {
      try {
        await deps.send(email, mail, `chat-${messageId}-${userId}`);
      } catch (error) {
        deps.log("chat_mail_failed", { messageId, error: String(error).slice(0, 200) });
        await deps.release(message.channelId, userId);
      }
    }
  } catch (error) {
    deps.log("chat_notify_failed", { messageId, error: String(error).slice(0, 200) });
  }
}
