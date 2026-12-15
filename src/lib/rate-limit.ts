import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

const hash = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 32);

/** Fixed-window rate limit backed by Postgres. Identifiers are hashed, never stored in plain text. */
export async function allowRequest(scope: string, identifier: string, limit: number, windowSeconds: number) {
  const { data, error } = await createAdminClient().rpc("hit_rate_limit", {
    p_key: `${scope}:${hash(identifier)}`,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) throw error;
  return data;
}

export async function requestIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
