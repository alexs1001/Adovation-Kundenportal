import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "@/lib/database.types";
import { createDemoClient, getDemoState } from "@/lib/demo/client";
import { publicEnv } from "@/lib/env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Acts as the logged-in user, so RLS applies. Visitors of the demo get a client that
 * only knows made-up data and cannot reach the database (see lib/demo).
 */
export async function createClient() {
  // Everything behind this client is per-request user data; never part of a prerendered shell.
  await connection();
  const demo = await getDemoState();
  if (demo) return createDemoClient(demo);

  const env = publicEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component: cookies are read-only there.
          // Session refresh happens in the proxy (Phase 1).
        }
      },
    },
  });
}
