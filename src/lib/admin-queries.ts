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
  /** Protected owner login (see protected_accounts): can never be removed. */
  isProtected: boolean;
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
      const [{ data }, isProtected] = await Promise.all([
        admin.auth.admin.getUserById(p.id),
        isProtectedAccount(p.id),
      ]);
      const user = data.user;
      return {
        id: p.id,
        email: user?.email ?? null,
        fullName: p.full_name,
        role: p.role,
        lastSignIn: user?.last_sign_in_at ?? null,
        invitedPending: Boolean(user?.invited_at && !user?.last_sign_in_at),
        isProtected,
      };
    }),
  );
}

/**
 * True for the protected owner login. The database refuses to delete, demote or
 * ban it anyway; this check lets the app explain that instead of failing. If the
 * check itself fails, the account is treated as protected (fail closed).
 */
export async function isProtectedAccount(userId: string): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("is_protected_account", { p_user_id: userId });
  if (error) {
    console.error(JSON.stringify({ event: "protected_check_failed", code: error.code ?? null }));
    return true;
  }
  return data === true;
}
