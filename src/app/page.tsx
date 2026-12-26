import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { homeHref } from "@/lib/nav";

/** Role switch: admins to the admin overview, clients to their dashboard. */
// Every page here depends on the logged-in user, so there is no static shell to prerender.
export const instant = false;

export default async function Home() {
  const session = await getSession();
  if (!session) redirect("/login?error=no_access");
  redirect(homeHref(session.profile.role === "admin"));
}
