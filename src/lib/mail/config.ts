import "server-only";
import { parseServerEnv, type ServerEnv } from "@/lib/env";

export type MailConfig = Pick<ServerEnv, "RESEND_API_KEY" | "ADMIN_BCC_EMAIL" | "MAIL_FROM">;

/** Mail settings, or null when sending is not set up (missing or invalid variables). */
export function mailConfigOrNull(): MailConfig | null {
  try {
    return parseServerEnv(process.env, ["RESEND_API_KEY", "ADMIN_BCC_EMAIL", "MAIL_FROM"]);
  } catch {
    return null;
  }
}
