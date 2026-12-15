import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface PortalUser {
  id: string;
  email: string | null;
  fullName: string | null;
  role: "admin" | "client";
  lastSignIn: string | null;
  invitedPending: boolean;
}

/** Profiles (via RLS, admin only) enriched with e-mail and sign-in data from Supabase Auth. */
export async function listPortalUsers(
  filter: { clientId: string } | { role: "admin" },
): Promise<PortalUser[]> {
  const supabase = await createClient();
  let query = supabase.from("profiles").select("id, role, full_name").order("created_at");
  query = "clientId" in filter ? query.eq("client_id", filter.clientId) : query.eq("role", filter.role);
  const { data: profiles, error } = await query;
  if (error) throw error;

  const admin = createAdminClient();
  return Promise.all(
    profiles.map(async (p) => {
      const { data } = await admin.auth.admin.getUserById(p.id);
      const user = data.user;
      return {
        id: p.id,
        email: user?.email ?? null,
        fullName: p.full_name,
        role: p.role,
        lastSignIn: user?.last_sign_in_at ?? null,
        invitedPending: Boolean(user?.invited_at && !user?.last_sign_in_at),
      };
    }),
  );
}
