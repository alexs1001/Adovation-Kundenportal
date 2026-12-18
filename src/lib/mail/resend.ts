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

/** HTTP statuses worth retrying: rate limit and temporary server errors. */
const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;

export interface SendOptions {
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Wait before the next attempt: Resend's Retry-After (capped at 5 s) or a short backoff. */
function retryDelay(response: Response, attempt: number): number {
  const header = Number(response.headers.get("retry-after"));
  if (Number.isFinite(header) && header > 0) return Math.min(header * 1000, 5000);
  return 500 * 2 ** (attempt - 1);
}

/**
 * Sends a mail via the Resend HTTP API. Retries rate limits and temporary
 * server errors (the idempotency key keeps retries from sending twice).
 * Throws on failure.
 */
export async function sendMail(
  mail: OutgoingMail,
  apiKey: string,
  from = DEFAULT_FROM,
  { fetchImpl = fetch, sleep = defaultSleep }: SendOptions = {},
): Promise<string> {
  const body = JSON.stringify({
    from,
    to: mail.to,
    bcc: mail.bcc && mail.bcc.length > 0 ? mail.bcc : undefined,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });

  for (let attempt = 1; ; attempt++) {
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        ...(mail.idempotencyKey ? { "idempotency-key": mail.idempotencyKey } : {}),
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });

    if (response.ok) {
      const data = (await response.json()) as { id?: string };
      return data.id ?? "";
    }
    if (attempt < MAX_ATTEMPTS && RETRYABLE.has(response.status)) {
      await response.body?.cancel().catch(() => {});
      await sleep(retryDelay(response, attempt));
      continue;
    }
    // Resend error bodies contain no recipient data, only a code and message.
    const detail = await response.text().catch(() => "");
    throw new Error(`Resend responded ${response.status}: ${detail.slice(0, 300)}`);
  }
}
