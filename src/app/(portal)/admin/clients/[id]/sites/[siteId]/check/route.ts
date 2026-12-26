import { getSession, isAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { checkConnection, getConnection } from "@/lib/tracking/connection";

/** State of a page's connection, asked every few seconds while it is being set up. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/admin/clients/[id]/sites/[siteId]/check">,
) {
  const headers = { "cache-control": "no-store" };
  const session = await getSession();
  if (!session || !isAdmin(session)) return Response.json({ error: "forbidden" }, { status: 403, headers });

  const { id, siteId } = await params;
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(id) || !uuid.test(siteId)) {
    return Response.json({ error: "not_found" }, { status: 404, headers });
  }
  const supabase = await createClient();
  const { data: site } = await supabase
    .from("tracking_sites")
    .select("site_id, domains, path")
    .eq("client_id", id)
    .eq("id", siteId)
    .maybeSingle();
  if (!site) return Response.json({ error: "not_found" }, { status: 404, headers });
  return Response.json(await checkConnection(site, await getConnection(siteId)), { headers });
}
