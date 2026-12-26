import "server-only";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";

/** The client whose campaigns or website a page shows. Others go where they belong. */
export async function requireArea(area: "campaigns" | "website"): Promise<string> {
  const session = await requireSession();
  const clientId = session.profile.client_id;
  if (session.profile.role === "admin" || !clientId) redirect("/admin");
  // Booked per client; the database holds back the visits as well (RLS).
  if (!session.features[area]) redirect("/dashboard");
  return clientId;
}
