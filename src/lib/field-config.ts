import { z } from "zod";
import { parseDecimal } from "@/lib/format";

/**
 * Per-client extra fields (clients.field_config). Keys are what the landing
 * page sends in `fields`, labels are shown in the portal and in e-mails.
 */
export const fieldDefinitionSchema = z.object({
  key: z
    .string()
    .regex(
      /^[a-z][a-z0-9_]{0,39}$/,
      "Technischer Name: nur Kleinbuchstaben, Ziffern und _ (beginnt mit Buchstabe)",
    ),
  label: z.string().trim().min(1, "Bezeichnung fehlt").max(80),
  type: z.enum(["text", "number", "select"]).default("text"),
  required: z.boolean().default(false),
  options: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
});

export const fieldConfigSchema = z
  .array(fieldDefinitionSchema)
  .max(30)
  .superRefine((fields, ctx) => {
    const seen = new Set<string>();
    fields.forEach((f, i) => {
      if (seen.has(f.key)) {
        ctx.addIssue({ code: "custom", path: [i, "key"], message: `Feld "${f.key}" ist doppelt` });
      }
      seen.add(f.key);
      if (f.type === "select" && (!f.options || f.options.length === 0)) {
        ctx.addIssue({ code: "custom", path: [i, "options"], message: "Auswahlfeld braucht Optionen" });
      }
    });
  });

export type FieldDefinition = z.infer<typeof fieldDefinitionSchema>;
export type FieldConfig = z.infer<typeof fieldConfigSchema>;

/** Parses stored config leniently: invalid entries are dropped instead of breaking the page. */
export function parseFieldConfig(value: unknown): FieldConfig {
  if (!Array.isArray(value)) return [];
  const out: FieldConfig = [];
  for (const entry of value) {
    const parsed = fieldDefinitionSchema.safeParse(entry);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

export const MAX_FIELD_TEXT_LENGTH = 1000;

export type FieldValidationResult =
  { ok: true; values: Record<string, string | number> } | { ok: false; errors: Record<string, string> };

/**
 * Checks submitted extra fields against the client's config. Unknown fields
 * are dropped, required fields enforced, values coerced to the field type.
 */
export function validateFields(config: FieldConfig, input: Record<string, unknown>): FieldValidationResult {
  const values: Record<string, string | number> = {};
  const errors: Record<string, string> = {};

  for (const field of config) {
    const raw = input[field.key];
    const empty = raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "");
    if (empty) {
      if (field.required) errors[field.key] = "Pflichtfeld fehlt";
      continue;
    }

    if (field.type === "number") {
      const num = typeof raw === "number" ? raw : typeof raw === "string" ? parseDecimal(raw) : null;
      if (num === null || !Number.isFinite(num)) {
        errors[field.key] = "Muss eine Zahl sein";
        continue;
      }
      values[field.key] = num;
      continue;
    }

    if (typeof raw !== "string" && typeof raw !== "number" && typeof raw !== "boolean") {
      errors[field.key] = "Muss Text sein";
      continue;
    }
    const text = String(raw).trim();
    if (text.length > MAX_FIELD_TEXT_LENGTH) {
      errors[field.key] = `Höchstens ${MAX_FIELD_TEXT_LENGTH} Zeichen`;
      continue;
    }
    if (field.type === "select" && field.options && !field.options.includes(text)) {
      errors[field.key] = "Ungültige Auswahl";
      continue;
    }
    values[field.key] = text;
  }

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, values };
}
