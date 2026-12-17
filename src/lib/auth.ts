import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Tables } from "@/lib/database.types";
import { PASSWORD_SET_FLAG } from "@/lib/password";
import { createClient } from "@/lib/supabase/server";

export interface Session {
  userId: string;
  email: string | null;
  profile: Tables<"profiles">;
  clientName: string | null;
  /** True once the user has set a password in the portal (see lib/password.ts). */
  hasPassword: boolean;
}

/** Logged-in user with profile, or null. Cached per request. */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return null;

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!profile) return null;

  let clientName: string | null = null;
  if (profile.client_id) {
    const { data: client } = await supabase
      .from("clients")
      .select("name")
      .eq("id", profile.client_id)
      .maybeSingle();
    clientName = client?.name ?? null;
  }
  return {
    userId: user.id,
    email: user.email ?? null,
    profile,
    clientName,
    hasPassword: user.user_metadata?.[PASSWORD_SET_FLAG] === true,
  };
});

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login?error=no_access");
  return session;
}

export async function requireAdmin(): Promise<Session> {
  const session = await requireSession();
  if (session.profile.role !== "admin") redirect("/leads");
  return session;
}

export const isAdmin = (session: Session) => session.profile.role === "admin";
