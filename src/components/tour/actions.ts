"use server";

import { requireSession } from "@/lib/auth";
import { updateDemoState } from "@/lib/demo/client";
import { createClient } from "@/lib/supabase/server";
import { TOUR_SEEN_FLAG } from "@/lib/tour/seen";

/** The user finished or skipped the tour: do not start it automatically again. */
export async function markTourSeen() {
  const session = await requireSession();
  if (session.tourSeen) return;
  if (session.demo) return updateDemoState((s) => ({ ...s, tourSeen: true }));
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ data: { [TOUR_SEEN_FLAG]: true } });
  if (error) {
    // Not worth an error message: the tour simply offers itself again next time.
    console.error(JSON.stringify({ event: "tour_seen_failed", code: error.code ?? null }));
  }
}
