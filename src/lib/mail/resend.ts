import "server-only";

export interface OutgoingMail {
  to: string[];
  bcc?: string[];
  subject: string;
  text: string;
  html: string;
  /** Prevents duplicate sends when a request is retried. */
  idempotencyKey?: string;
}

export const DEFAULT_FROM = "Adovation Lead System <leads@adovation.de>";

/** Sends a mail via the Resend HTTP API. Throws on failure. */
export async function sendMail(mail: OutgoingMail, apiKey: string, from = DEFAULT_FROM): Promise<string> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
      ...(mail.idempotencyKey ? { "idempotency-key": mail.idempotencyKey } : {}),
    },
    body: JSON.stringify({
      from,
      to: mail.to,
      bcc: mail.bcc && mail.bcc.length > 0 ? mail.bcc : undefined,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    // Resend error bodies contain no recipient data, only a code and message.
    const detail = await response.text().catch(() => "");
    throw new Error(`Resend responded ${response.status}: ${detail.slice(0, 300)}`);
  }
  const data = (await response.json()) as { id?: string };
  return data.id ?? "";
}
