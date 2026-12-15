import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { exportFileName, leadsToCsv } from "@/lib/leads/export";
import { exportLeads, parseLeadFilters } from "@/lib/leads/queries";
import { createClient } from "@/lib/supabase/server";

/** CSV download of the leads matching the list filters. RLS limits what is exported. */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", request.url), 303);
  const admin = session.profile.role === "admin";

  const filters = parseLeadFilters(Object.fromEntries(request.nextUrl.searchParams));
  const leads = await exportLeads(filters, { admin });

  let slug: string | null = null;
  const clientId = admin ? filters.clientId : session.profile.client_id;
  if (clientId) {
    const supabase = await createClient();
    const { data } = await supabase.from("clients").select("slug").eq("id", clientId).maybeSingle();
    slug = data?.slug ?? null;
  }

  return new NextResponse(leadsToCsv(leads, { admin }), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${exportFileName(slug)}"`,
      "cache-control": "private, no-store",
    },
  });
}
