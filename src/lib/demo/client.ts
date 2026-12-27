import "server-only";
import { createClient, type User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/lib/database.types";
import { PASSWORD_SET_FLAG } from "@/lib/password";
import { TOUR_SEEN_FLAG } from "@/lib/tour/seen";
import { buildDemoData, DEMO_EMAIL, DEMO_USER_ID, type DemoData } from "./data";
import { DEMO_COOKIE, demoCookieOptions, parseDemoState, serializeDemoState, type DemoState } from "./mode";
import { demoFetch } from "./rest";

/** What the visitor has seen so far, or null outside the demo. */
export async function getDemoState(): Promise<DemoState | null> {
  return parseDemoState((await cookies()).get(DEMO_COOKIE)?.value);
}

/** Remembers in the visitor's own cookie what they have seen. Only in Server Actions and route handlers. */
export async function updateDemoState(change: (state: DemoState) => DemoState) {
  const state = await getDemoState();
  if (state) (await cookies()).set(DEMO_COOKIE, serializeDemoState(change(state)), demoCookieOptions);
}

const FRESH_MS = 5 * 60_000;
let cached: DemoData | null = null;

/** Shared by all visitors for a few minutes; it only depends on the time. */
function currentData({ readMessages, readChannels }: DemoState): DemoData {
  const now = Math.floor(Date.now() / FRESH_MS) * FRESH_MS;
  if (cached?.now !== now) cached = buildDemoData(now);
  const { tables } = cached;
  const known = new Set(tables.message_reads.map((r) => r.message_id));
  const reads = tables.messages
    .filter((m) => readMessages.includes(m.id) && !known.has(m.id))
    .map((m) => ({ message_id: m.id, user_id: DEMO_USER_ID, read_at: m.created_at }));
  const chatReads = tables.chat_reads.map((r) =>
    r.user_id === DEMO_USER_ID && readChannels.includes(r.channel_id)
      ? { ...r, last_read_at: new Date(now).toISOString() }
      : r,
  );
  return {
    ...cached,
    tables: { ...tables, message_reads: [...tables.message_reads, ...reads], chat_reads: chatReads },
  };
}

/**
 * Supabase client of the demo. It has no address and no key of the real project, and all
 * its requests are answered from memory (see rest.ts).
 */
export function createDemoClient(state: DemoState) {
  const client = createClient<Database>("https://demo.invalid", "demo", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: demoFetch(() => currentData(state)) },
  });
  const user: User = {
    id: DEMO_USER_ID,
    email: DEMO_EMAIL,
    aud: "authenticated",
    app_metadata: {},
    user_metadata: { [PASSWORD_SET_FLAG]: true, [TOUR_SEEN_FLAG]: state.tourSeen },
    created_at: new Date(0).toISOString(),
  };
  client.auth.getUser = async () => ({ data: { user }, error: null });
  return client;
}
