import { createHmac, timingSafeEqual } from "node:crypto";
import type { LeadStatus } from "@/lib/database.types";

/**
 * Signed links in lead e-mails ("Kontaktiert", "Termin", "Kein Interesse").
 * A link carries the lead, the target status and the status the lead had when
 * the mail was sent. It only works while the lead still has that status, so
 * each link can change the lead once, and it expires after LINK_TTL_DAYS.
 */
export const ACTION_LINKS = [
  { status: "contacted", label: "Kontaktiert" },
  { status: "appointment", label: "Termin vereinbart" },
  { status: "lost", label: "Kein Interesse" },
] as const satisfies readonly { status: LeadStatus; label: string }[];

export type ActionStatus = (typeof ACTION_LINKS)[number]["status"];

export const LINK_TTL_DAYS = 30;

export interface ActionPayload {
  leadId: string;
  status: ActionStatus;
  fromStatus: LeadStatus;
  /** Expiry, seconds since epoch. */
  expires: number;
}

const b64 = (data: Buffer | string) => Buffer.from(data).toString("base64url");

function sign(part: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(`lead-action:${part}`).digest();
}

export function createActionToken(payload: ActionPayload, secret: string): string {
  const part = b64(JSON.stringify([payload.leadId, payload.status, payload.fromStatus, payload.expires]));
  return `${part}.${b64(sign(part, secret))}`;
}

export function verifyActionToken(
  token: string,
  secret: string,
  now: Date = new Date(),
): ActionPayload | null {
  const [part, signature, ...rest] = token.split(".");
  if (!part || !signature || rest.length > 0 || token.length > 400) return null;

  const expected = sign(part, secret);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!Array.isArray(decoded) || decoded.length !== 4) return null;
  const [leadId, status, fromStatus, expires] = decoded as unknown[];
  if (
    typeof leadId !== "string" ||
    !ACTION_LINKS.some((a) => a.status === status) ||
    typeof fromStatus !== "string" ||
    typeof expires !== "number"
  ) {
    return null;
  }
  if (expires * 1000 < now.getTime()) return null;
  return { leadId, status: status as ActionStatus, fromStatus: fromStatus as LeadStatus, expires };
}

/** The three status links for a lead in its current status. */
export function actionLinksFor(
  lead: { id: string; status: LeadStatus },
  appUrl: string,
  secret: string,
  now: Date = new Date(),
): { label: string; url: string }[] {
  const expires = Math.floor(now.getTime() / 1000) + LINK_TTL_DAYS * 86_400;
  const base = appUrl.replace(/\/$/, "");
  return ACTION_LINKS.filter((a) => a.status !== lead.status).map((a) => ({
    label: a.label,
    url: `${base}/l/${createActionToken({ leadId: lead.id, status: a.status, fromStatus: lead.status, expires }, secret)}`,
  }));
}
