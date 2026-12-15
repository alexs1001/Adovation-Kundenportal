import { z } from "zod";

/**
 * Environment variables. Public values are inlined by Next.js at build time,
 * so they must be referenced literally (process.env.NEXT_PUBLIC_...).
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.url(),
});

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  RESEND_API_KEY: z.string().min(1),
  ADMIN_BCC_EMAIL: z.email(),
  CRON_SECRET: z.string().min(16),
  MAIL_FROM: z.string().min(3).default("Adovation Lead System <leads@adovation.de>"),
  /** Signs the status links in lead e-mails. Without it, mails go out without those links. */
  MAIL_LINK_SECRET: z.string().min(32).optional(),
});

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

function format(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
}

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const result = publicSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid public environment variables (${format(result.error)}). See .env.example.`);
  }
  return result.data;
}

/** Validates only the server variables that are actually requested. */
export function parseServerEnv<K extends keyof ServerEnv>(
  source: Record<string, string | undefined>,
  keys: readonly K[],
): Pick<ServerEnv, K> {
  const issues: string[] = [];
  const out: Partial<ServerEnv> = {};
  for (const key of keys) {
    const result = serverSchema.shape[key].safeParse(source[key]);
    if (result.success) {
      out[key] = result.data;
    } else {
      issues.push(`${key}: ${result.error.issues.map((i) => i.message).join(", ")}`);
    }
  }
  if (issues.length > 0) {
    throw new Error(`Invalid server environment variables (${issues.join("; ")}). See .env.example.`);
  }
  return out as Pick<ServerEnv, K>;
}

export function publicEnv(): PublicEnv {
  return parsePublicEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });
}
