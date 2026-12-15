import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { parseServerEnv, publicEnv } from "@/lib/env";

/**
 * Service-role client. BYPASSES ROW LEVEL SECURITY.
 * Only for trusted server code such as lead ingestion (POST /api/leads),
 * cron jobs and admin actions that have already checked the caller's role.
 */
export function createAdminClient() {
  const { NEXT_PUBLIC_SUPABASE_URL } = publicEnv();
  const { SUPABASE_SERVICE_ROLE_KEY } = parseServerEnv(process.env, ["SUPABASE_SERVICE_ROLE_KEY"]);

  return createClient<Database>(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
