import { redirect } from "next/navigation";
import { PerformanceView } from "@/components/page-performance/performance-view";
import { requireSession } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { listTrackingSites } from "@/lib/tracking/queries";
import { readPerfParams } from "@/lib/tracking/search-params";

export const metadata = { title: "Page-Performance · Adovation Kundenportal" };

/** Page performance of the logged-in client's own landing pages. Admins use the client pages. */
export default async function PerformancePage({ searchParams }: PageProps<"/performance">) {
  const session = await requireSession();
  const clientId = session.profile.client_id;
  if (session.profile.role === "admin" || !clientId) redirect("/admin");
  // Switched on per client by an admin; the database enforces the same rule (RLS).
  if (!session.features.performance) redirect("/leads");

  const sites = await listTrackingSites(clientId);
  const { range, siteId, compare } = readPerfParams(
    await searchParams,
    sites.map((s) => s.id),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Page-Performance</h1>
        <p className="text-muted mt-1 text-sm">
          {session.clientName ? `${session.clientName} · ` : ""}
          Wie gut Ihre Landingpages Besucher zu Anfragen und Terminen machen.
        </p>
      </div>
      <PerformanceView
        clientId={clientId}
        sites={sites}
        range={range}
        siteId={siteId}
        compare={compare}
        basePath="/performance"
        appUrl={publicEnv().NEXT_PUBLIC_APP_URL}
        admin={false}
      />
    </div>
  );
}
