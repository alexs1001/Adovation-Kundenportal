import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { formatRelative } from "@/lib/format";
import { leadProblem, listClients, parseLeadFilters, searchLeads } from "@/lib/leads/queries";
import type { SearchHit } from "@/lib/search";

const NO_STORE = { headers: { "cache-control": "private, no-store" } };

/** Leads (and for admins clients) for the command palette. RLS limits what is found. */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401, ...NO_STORE });
  const admin = session.profile.role === "admin";

  const { q } = parseLeadFilters({ q: request.nextUrl.searchParams.get("q") ?? "" });
  if (q.length < 2) return NextResponse.json({ hits: [] }, NO_STORE);

  const [leads, clients] = await Promise.all([searchLeads(q), admin ? listClients() : []]);
  const names = new Map(clients.map((c) => [c.id, c.name]));
  const needle = q.toLocaleLowerCase("de");

  const hits: SearchHit[] = [
    ...clients
      .filter((c) => c.name.toLocaleLowerCase("de").includes(needle))
      .slice(0, 4)
      .map((c): SearchHit => ({ kind: "client", id: c.id, title: c.name, detail: "Kunde" })),
    ...leads.map((l): SearchHit => ({
      kind: "lead",
      id: l.id,
      title: l.name || l.phone || "Ohne Namen",
      detail: [names.get(l.client_id), leadProblem(l.fields) ?? l.postal_code, formatRelative(l.created_at)]
        .filter(Boolean)
        .join(" · "),
      status: l.status,
    })),
  ];
  return NextResponse.json({ hits }, NO_STORE);
}
