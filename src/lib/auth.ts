import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Tables } from "@/lib/database.types";
import { getDemoState } from "@/lib/demo/client";
import { displayNameOf } from "@/lib/display-name";
import { PASSWORD_SET_FLAG } from "@/lib/password";
import { createClient } from "@/lib/supabase/server";
import { TOUR_SEEN_FLAG } from "@/lib/tour/seen";

export interface Session {
  userId: string;
  email: string | null;
  profile: Tables<"profiles">;
  clientName: string | null;
  /** Name the user gave under "Mein Zugang", else the one from the invitation. */
  displayName: string | null;
  /** Sections this user may open. Admins see everything; clients what an admin switched on. */
  features: { reports: boolean; campaigns: boolean; website: boolean };
  /** True once the user has set a password in the portal (see lib/password.ts). */
  hasPassword: boolean;
  /** True once the user finished or skipped the guided tour. */
  tourSeen: boolean;
  /** Visitor of the demo ("/demo"): made-up data, nothing can be saved. */
  demo: boolean;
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
  let features = { reports: true, campaigns: true, website: true };
  if (profile.client_id) {
    const { data: client } = await supabase
      .from("clients")
      .select("name, show_reports, show_campaigns, show_website")
      .eq("id", profile.client_id)
      .maybeSingle();
    clientName = client?.name ?? null;
    if (profile.role !== "admin") {
      features = {
        reports: client?.show_reports ?? false,
        campaigns: client?.show_campaigns ?? false,
        website: client?.show_website ?? false,
      };
    }
  }
  return {
    userId: user.id,
    email: user.email ?? null,
    profile,
    clientName,
    displayName: displayNameOf(user.user_metadata, profile.full_name),
    features,
    hasPassword: user.user_metadata?.[PASSWORD_SET_FLAG] === true,
    tourSeen: user.user_metadata?.[TOUR_SEEN_FLAG] === true,
    demo: (await getDemoState()) !== null,
  };
});

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login?error=no_access");
  return session;
}

export async function requireAdmin(): Promise<Session> {
  const session = await requireSession();
  if (session.profile.role !== "admin") redirect("/dashboard");
  return session;
}

export const isAdmin = (session: Session) => session.profile.role === "admin";
