/**
 * Flag in the Supabase user metadata: the user finished or skipped the guided tour.
 * Kept per account, so the tour does not start again on a second device. It only
 * steers the interface, never permissions (same pattern as lib/password.ts).
 */
export const TOUR_SEEN_FLAG = "tour_seen";
