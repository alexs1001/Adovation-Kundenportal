import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

const hash = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 32);

/**
 * Fixed-window rate limit backed by Postgres. Identifiers are hashed, never stored in plain text.
 *
 * Fails open: if the limiter itself is unavailable (database error, missing
 * service-role key), the request is allowed and the problem is logged. A broken
 * limiter must not lock everyone out of the login; Supabase Auth has its own limits.
 */
export async function allowRequest(
  scope: string,
  identifier: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient().rpc("hit_rate_limit", {
      p_key: `${scope}:${hash(identifier)}`,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) throw error;
    return data;
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "rate_limit_unavailable",
        scope,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return true;
  }
}

export async function requestIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
