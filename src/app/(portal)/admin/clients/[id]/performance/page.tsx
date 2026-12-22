import { pageTitle } from "@/lib/brand";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PerformanceView } from "@/components/page-performance/performance-view";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { listTrackingSites } from "@/lib/tracking/queries";
import { readPerfParams } from "@/lib/tracking/search-params";
import { ClientTabs } from "../client-tabs";

export const metadata = { title: pageTitle("Page-Performance") };

export default async function ClientPerformancePage({
  params,
  searchParams,
}: PageProps<"/admin/clients/[id]/performance">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: client }, sites] = await Promise.all([
    supabase.from("clients").select("id, name, show_performance").eq("id", id).maybeSingle(),
    listTrackingSites(id),
  ]);
  if (!client) notFound();
  const { range, siteId, compare } = readPerfParams(
    await searchParams,
    sites.map((s) => s.id),
  );

  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/admin", label: "Kunden" }} title={client.name} />
      <ClientTabs clientId={id} active="performance" />
      <p className="text-muted text-sm">
        {client.show_performance ? (
          <>
            <span aria-hidden className="bg-ok mr-1.5 inline-block size-2 rounded-full" />
            Der Kunde sieht diesen Reiter in seinem Zugang.
          </>
        ) : (
          <>
            <span aria-hidden className="bg-line-strong mr-1.5 inline-block size-2 rounded-full" />
            Nur für Adovation sichtbar. Freischalten unter{" "}
            <Link href={`/admin/clients/${id}`} className="hover:text-ink underline underline-offset-2">
              Übersicht → Was der Kunde sieht
            </Link>
            .
          </>
        )}
      </p>
      <PerformanceView
        clientId={id}
        sites={sites}
        range={range}
        siteId={siteId}
        compare={compare}
        basePath={`/admin/clients/${id}/performance`}
        appUrl={publicEnv().NEXT_PUBLIC_APP_URL}
        admin
      />
    </div>
  );
}
