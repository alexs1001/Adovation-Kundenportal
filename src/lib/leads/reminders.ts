import type { Json, LeadStatus } from "@/lib/database.types";
import type { FieldConfig } from "@/lib/field-config";
import {
  leadDetailRows,
  type LeadForMail,
  type MailActionLink,
  type RenderedMail,
  actionLinesText,
  actionLinksHtml,
} from "@/lib/mail/lead-notification";
import { escapeHtml } from "@/lib/mail/escape";

/**
 * Reminder mails (CLAUDE.md section 7):
 * - owner_1h: the lead is an owner ("Eigentümer") and still new after 1 hour
 * - followup_24h: any lead still new after 24 hours
 * Each kind is sent at most once per lead and recorded as a reminder_sent
 * event whose note identifies the kind.
 */
export type ReminderKind = "owner_1h" | "followup_24h";

export const REMINDER_NOTES: Record<ReminderKind, string> = {
  owner_1h: "Erinnerung nach 1 Stunde gesendet (Eigentümer)",
  followup_24h: "Nachfrage nach 24 Stunden gesendet",
};

const HOUR = 3_600_000;
/** Leads older than this get no reminders, so a delayed scheduler start does not mail old leads. */
export const MAX_AGE_HOURS = 72;

export function reminderKindFromNote(note: string | null): ReminderKind | null {
  const entry = Object.entries(REMINDER_NOTES).find(([, text]) => text === note);
  return entry ? (entry[0] as ReminderKind) : null;
}

/** True if a field whose key or label mentions "eigentum" holds a value starting with "Eigentümer". */
export function isOwnerLead(fields: Record<string, Json | undefined>, fieldConfig: FieldConfig): boolean {
  const labels = new Map(fieldConfig.map((f) => [f.key, f.label]));
  return Object.entries(fields).some(([key, value]) => {
    if (typeof value !== "string") return false;
    const name = `${key} ${labels.get(key) ?? ""}`.toLowerCase();
    return name.includes("eigentum") && /^\s*eigentümer/i.test(value);
  });
}

export interface ReminderCandidate {
  createdAt: string;
  status: LeadStatus;
  isTest: boolean;
  fields: Record<string, Json | undefined>;
  sent: Set<ReminderKind>;
}

export function dueReminder(
  lead: ReminderCandidate,
  fieldConfig: FieldConfig,
  now: Date = new Date(),
): ReminderKind | null {
  if (lead.status !== "new" || lead.isTest) return null;
  const age = now.getTime() - new Date(lead.createdAt).getTime();
  if (age >= MAX_AGE_HOURS * HOUR) return null;
  if (age >= 24 * HOUR) return lead.sent.has("followup_24h") ? null : "followup_24h";
  if (age >= HOUR && !lead.sent.has("owner_1h") && isOwnerLead(lead.fields, fieldConfig)) return "owner_1h";
  return null;
}

const SUBJECTS: Record<ReminderKind, string> = {
  owner_1h: "Erinnerung: Eigentümer-Lead wartet auf Ihren Anruf",
  followup_24h: "Nachfrage: Wurde der Lead schon kontaktiert?",
};

const INTROS: Record<ReminderKind, string> = {
  owner_1h:
    "vor über einer Stunde ist ein Lead eingegangen, der noch nicht als kontaktiert markiert ist. Es handelt sich um einen Eigentümer, also einen besonders aussichtsreichen Interessenten.",
  followup_24h:
    "vor 24 Stunden ist der folgende Lead eingegangen und steht im Portal noch auf „Neu“. Wurde er schon kontaktiert? Dann setzen Sie den Status bitte kurz über einen der Links unten.",
};

export function renderReminder(
  kind: ReminderKind,
  lead: LeadForMail,
  fieldConfig: FieldConfig,
  portalUrl: string,
  actions: MailActionLink[] = [],
): RenderedMail {
  const rows = leadDetailRows(lead, fieldConfig);
  const leadUrl = `${portalUrl.replace(/\/$/, "")}/leads/${encodeURIComponent(lead.id)}`;

  const text = [
    "Hallo,",
    "",
    INTROS[kind],
    "",
    "Lead-Details:",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    `Lead im Portal öffnen: ${leadUrl}`,
    ...actionLinesText(actions),
    "",
    "Viele Grüße",
    "Adovation Lead System",
  ].join("\n");

  const rowHtml = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:2px 16px 2px 0;color:#6e6e73;vertical-align:top;white-space:nowrap">${escapeHtml(label)}:</td><td style="padding:2px 0">${escapeHtml(value)}</td></tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="de">
<body style="margin:0;padding:24px;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1d1d1f;line-height:1.5;font-size:15px">
<p>Hallo,</p>
<p>${escapeHtml(INTROS[kind])}</p>
<p style="margin-bottom:4px"><strong>Lead-Details:</strong></p>
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:15px">${rowHtml}</table>
<p><a href="${escapeHtml(leadUrl)}" style="display:inline-block;background:#1d1d1f;color:#ffffff;padding:12px 20px;border-radius:10px;text-decoration:none">Lead im Portal öffnen</a></p>
${actionLinksHtml(actions)}<p>Viele Grüße<br>Adovation Lead System</p>
</body>
</html>`;

  return { subject: SUBJECTS[kind], text, html };
}
