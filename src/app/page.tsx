import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

/** Role switch: admins to the admin overview, clients to what needs doing today. */
// Every page here depends on the logged-in user, so there is no static shell to prerender.
export const instant = false;

export default async function Home() {
  const session = await getSession();
  if (!session) redirect("/login?error=no_access");
  redirect(session.profile.role === "admin" ? "/admin" : "/heute");
}
