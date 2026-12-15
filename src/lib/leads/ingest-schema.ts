import { z } from "zod";

/** Empty strings and null count as "not provided". */
const blankToUndefined = (v: unknown) =>
  v === null || (typeof v === "string" && v.trim() === "") ? undefined : v;

const text = (max: number) => z.preprocess(blankToUndefined, z.string().trim().max(max).optional());

export const leadPayloadSchema = z
  .object({
    name: text(200),
    phone: z.preprocess(
      blankToUndefined,
      z
        .string()
        .trim()
        .max(50)
        .regex(/^[0-9+()/.\-\s]+$/, "Telefonnummer enthält ungültige Zeichen")
        .refine((v) => (v.match(/\d/g) ?? []).length >= 5, "Telefonnummer ist zu kurz")
        .optional(),
    ),
    email: z.preprocess(blankToUndefined, z.email("E-Mail-Adresse ist ungültig").max(254).optional()),
    postal_code: z.preprocess(
      blankToUndefined,
      z
        .string()
        .trim()
        .regex(/^[0-9A-Za-z\- ]{3,10}$/, "Postleitzahl ist ungültig")
        .optional(),
    ),
    fields: z.preprocess(
      (v) => (v === null ? undefined : v),
      z.record(z.string().max(40), z.unknown()).default({}),
    ),
    meta: z.preprocess(
      (v) => (v === null ? undefined : v),
      z
        .object({
          landing_page: text(2000),
          campaign: text(200),
          utm_source: text(200),
          utm_medium: text(200),
          utm_campaign: text(200),
          utm_term: text(200),
          utm_content: text(200),
          gclid: text(300),
          external_id: text(100),
        })
        .default({}),
    ),
    // Honeypot. Real visitors never fill it. Bots sometimes send non-string
    // values; those count as filled (spam) instead of failing validation.
    website: z.preprocess(
      (v) =>
        v === null || v === undefined
          ? undefined
          : (typeof v === "string" ? v : JSON.stringify(v)).slice(0, 500),
      z.string().optional(),
    ),
  })
  .refine((d) => d.phone !== undefined || d.email !== undefined, {
    message: "Telefonnummer oder E-Mail-Adresse ist erforderlich",
    path: ["phone"],
  });

export type LeadPayload = z.infer<typeof leadPayloadSchema>;

/** Flattens zod issues to { "path.to.field": "message" } for 422 responses. */
export function issuesToErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    errors[key] ??= issue.message;
  }
  return errors;
}

const TEST_NAME = /^\s*test(\s|$|[-_.:\d])/i;

/** Test leads: name recognisable as a test, e.g. "Test", "test lead", "TEST-123". */
export function isTestLead(payload: Pick<LeadPayload, "name">): boolean {
  return payload.name !== undefined && TEST_NAME.test(payload.name);
}

const URL_PATTERN = /(https?:\/\/|www\.)\S+/i;

/** Reasons a lead looks like spam. Empty array = looks fine. */
export function spamSignals(payload: LeadPayload, fields: Record<string, string | number>): string[] {
  const signals: string[] = [];
  if (payload.website && payload.website.trim() !== "") signals.push("honeypot");
  if (payload.name && URL_PATTERN.test(payload.name)) signals.push("url_in_name");
  const linkCount = Object.values(fields).filter((v) => typeof v === "string" && URL_PATTERN.test(v)).length;
  if (linkCount >= 2) signals.push("links_in_fields");
  return signals;
}
