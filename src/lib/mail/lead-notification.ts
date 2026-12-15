import type { FieldConfig } from "@/lib/field-config";
import { telHref } from "@/lib/format";
import { escapeHtml } from "./escape";

export const LEAD_NOTIFICATION_SUBJECT = "Neuer Lead über das Adovation-System";

export interface LeadForMail {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  postal_code: string | null;
  fields: Record<string, string | number>;
}

export interface MailActionLink {
  label: string;
  url: string;
}

export interface RenderedMail {
  subject: string;
  text: string;
  html: string;
}

function formatValue(value: string | number): string {
  return typeof value === "number" ? value.toLocaleString("de-DE") : value;
}

/** Label/value rows in the order customers know: base fields, then the client's extra fields. */
export function leadDetailRows(lead: LeadForMail, fieldConfig: FieldConfig): [string, string][] {
  const rows: [string, string | null][] = [
    ["Name", lead.name],
    ["Telefonnummer", lead.phone],
    ["E-Mail", lead.email],
    ["Postleitzahl", lead.postal_code],
  ];
  for (const field of fieldConfig) {
    const value = lead.fields[field.key];
    rows.push([field.label, value === undefined ? null : formatValue(value)]);
  }
  // Fields the lead does not have are left out.
  return rows.filter((r): r is [string, string] => r[1] !== null && r[1].trim() !== "");
}

/** E-mail for a new lead, in the format from CLAUDE.md section 7. */
export function renderLeadNotification(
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
    "es ist ein neuer Lead über das Adovation-System eingegangen.",
    "",
    "Lead-Details:",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    "Bitte nehmen Sie zeitnah Kontakt mit dem Interessenten auf.",
    `Lead im Portal öffnen: ${leadUrl}`,
    ...actionLinesText(actions),
    "",
    "Viele Grüße",
    "Adovation Lead System",
  ].join("\n");

  const rowHtml = rows
    .map(([label, value]) => {
      const safe = escapeHtml(value);
      const linked =
        label === "Telefonnummer"
          ? `<a href="${escapeHtml(telHref(value))}" style="color:#1d1d1f">${safe}</a>`
          : label === "E-Mail"
            ? `<a href="mailto:${escapeHtml(value)}" style="color:#1d1d1f">${safe}</a>`
            : safe;
      return `<tr><td style="padding:2px 16px 2px 0;color:#6e6e73;vertical-align:top;white-space:nowrap">${escapeHtml(label)}:</td><td style="padding:2px 0">${linked}</td></tr>`;
    })
    .join("");

  const html = `<!doctype html>
<html lang="de">
<body style="margin:0;padding:24px;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1d1d1f;line-height:1.5;font-size:15px">
<p>Hallo,</p>
<p>es ist ein neuer Lead über das Adovation-System eingegangen.</p>
<p style="margin-bottom:4px"><strong>Lead-Details:</strong></p>
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:15px">${rowHtml}</table>
<p>Bitte nehmen Sie zeitnah Kontakt mit dem Interessenten auf.</p>
<p><a href="${escapeHtml(leadUrl)}" style="display:inline-block;background:#1d1d1f;color:#ffffff;padding:12px 20px;border-radius:10px;text-decoration:none">Lead im Portal öffnen</a></p>
${actionLinksHtml(actions)}<p>Viele Grüße<br>Adovation Lead System</p>
</body>
</html>`;

  return { subject: LEAD_NOTIFICATION_SUBJECT, text, html };
}

/** "Status direkt setzen" block: plain-text lines. */
export function actionLinesText(actions: MailActionLink[]): string[] {
  if (actions.length === 0) return [];
  return ["", "Status direkt setzen:", ...actions.map((a) => `${a.label}: ${a.url}`)];
}

/** "Status direkt setzen" block: small outlined buttons. */
export function actionLinksHtml(actions: MailActionLink[]): string {
  if (actions.length === 0) return "";
  const buttons = actions
    .map(
      (a) =>
        `<a href="${escapeHtml(a.url)}" style="display:inline-block;margin:0 8px 8px 0;border:1px solid #d2d2d7;color:#1d1d1f;padding:8px 14px;border-radius:10px;text-decoration:none;font-size:14px">${escapeHtml(a.label)}</a>`,
    )
    .join("");
  return `<p style="margin:16px 0 6px;color:#6e6e73;font-size:13px">Status direkt setzen:</p>
<p style="margin-top:0">${buttons}</p>
`;
}
