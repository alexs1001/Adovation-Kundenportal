import Link from "next/link";
import { listPortalUsers } from "@/lib/admin-queries";
import { requireAdmin } from "@/lib/auth";
import { formatCurrency, formatPercent } from "@/lib/format";
import { getLeadStats } from "@/lib/leads/queries";
import { createClient } from "@/lib/supabase/server";
import { InviteForm } from "./invite-form";
import { UsersList } from "./users-list";

export const metadata = { title: "Kunden · Adovation Kundenportal" };

export default async function AdminPage() {
  const session = await requireAdmin();
  const supabase = await createClient();
  const [{ data: clients }, stats, admins] = await Promise.all([
    supabase.from("clients").select("id, name, slug, active").order("name"),
    getLeadStats(null),
    listPortalUsers({ role: "admin" }),
  ]);
  const byClient = new Map(stats.map((s) => [s.clientId, s]));

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Kunden</h1>
        <Link
          href="/admin/clients/new"
          className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
        >
          Neuer Kunde
        </Link>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-zinc-100">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-muted bg-zinc-50 text-left text-xs">
            <tr>
              <th className="px-4 py-2.5 font-medium">Kunde</th>
              <th className="px-4 py-2.5 text-right font-medium">Leads</th>
              <th className="px-4 py-2.5 text-right font-medium">Neu</th>
              <th className="px-4 py-2.5 text-right font-medium">Kontaktquote</th>
              <th className="px-4 py-2.5 text-right font-medium">Aufträge</th>
              <th className="px-4 py-2.5 text-right font-medium">Auftragswert</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {(clients ?? []).map((c) => {
              const s = byClient.get(c.id);
              return (
                <tr key={c.id} className="hover:bg-zinc-50">
                  <td className="px-4 py-3">
                    <Link href={`/admin/clients/${c.id}`} className="font-medium hover:underline">
                      {c.name}
                    </Link>
                    {!c.active && <span className="text-muted ml-2 text-xs">inaktiv</span>}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <Link href={`/leads?client=${c.id}&status=all`} className="hover:underline">
                      {s?.total ?? 0}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{s?.newCount ?? 0}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatPercent(s?.contacted ?? 0, s?.total ?? 0)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{s?.won ?? 0}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(s?.wonValue ?? 0)}</td>
                </tr>
              );
            })}
            {(clients ?? []).length === 0 && (
              <tr>
                <td colSpan={6} className="text-muted px-4 py-6 text-center">
                  Noch keine Kunden angelegt.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Admins</h2>
        <UsersList users={admins} back="/admin" currentUserId={session.userId} />
        <InviteForm clientId={null} role="admin" />
      </section>
    </div>
  );
}
