import Link from "next/link";
import { notFound } from "next/navigation";
import { PerformanceView } from "@/components/page-performance/performance-view";
import { BackLink } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { listTrackingSites } from "@/lib/tracking/queries";
import { readPerfParams } from "@/lib/tracking/search-params";
import { ClientTabs } from "../client-tabs";

export const metadata = { title: "Page-Performance · Adovation Kundenportal" };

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
      <div>
        <BackLink href="/admin">Kunden</BackLink>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">{client.name}</h1>
      </div>
      <ClientTabs clientId={id} active="performance" />
      <p className="text-muted text-sm">
        {client.show_performance ? (
          <>
            <span aria-hidden className="mr-1.5 inline-block size-2 rounded-full bg-emerald-500" />
            Der Kunde sieht diesen Reiter in seinem Zugang.
          </>
        ) : (
          <>
            <span aria-hidden className="mr-1.5 inline-block size-2 rounded-full bg-zinc-300" />
            Nur für Adovation sichtbar. Freischalten unter{" "}
            <Link href={`/admin/clients/${id}`} className="underline underline-offset-2 hover:text-zinc-900">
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
