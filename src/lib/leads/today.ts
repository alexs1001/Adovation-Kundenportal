import "server-only";
import { createClient } from "@/lib/supabase/server";
import { berlinToday } from "@/lib/tracking/range";
import { OPEN_STATUSES } from "./follow-up";

/** Rows shown per section; the headings show the full number. */
export const TODAY_LIMIT = 50;

const COLUMNS =
  "id, client_id, created_at, name, phone, email, postal_code, status, fields, follow_up_on, follow_up_note";

/**
 * Leads that need a call now. RLS limits clients to their own leads.
 * - due: follow-up today or earlier, oldest first
 * - fresh: new leads without a follow-up, newest first
 * - upcoming: follow-ups on later days
 */
export async function getTodayLeads(today: string = berlinToday()) {
  const supabase = await createClient();
  const base = () =>
    supabase
      .from("leads")
      .select(COLUMNS, { count: "exact" })
      .eq("is_test", false)
      .in("status", OPEN_STATUSES)
      .limit(TODAY_LIMIT);

  const [overdue, dueToday, fresh, upcoming] = await Promise.all([
    base().lt("follow_up_on", today).order("follow_up_on").order("created_at"),
    base().eq("follow_up_on", today).order("created_at"),
    base().eq("status", "new").is("follow_up_on", null).order("created_at", { ascending: false }),
    base().gt("follow_up_on", today).order("follow_up_on").order("created_at"),
  ]);
  const section = (result: typeof overdue) => {
    if (result.error) throw result.error;
    return { leads: result.data, total: result.count ?? 0 };
  };
  return {
    today,
    overdue: section(overdue),
    dueToday: section(dueToday),
    fresh: section(fresh),
    upcoming: section(upcoming),
  };
}

export type TodayLead = Awaited<ReturnType<typeof getTodayLeads>>["fresh"]["leads"][number];

/** Number of leads that need a call now, for the menu badge. */
export async function countTodayLeads(today: string = berlinToday()): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("leads")
    .select("id", { count: "exact", head: true })
    .eq("is_test", false)
    .in("status", OPEN_STATUSES)
    .or(`follow_up_on.lte.${today},and(status.eq.new,follow_up_on.is.null)`);
  if (error) throw error;
  return count ?? 0;
}
