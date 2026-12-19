import Link from "next/link";
import { Card, primaryButton } from "@/components/ui";
import { listPortalUsers } from "@/lib/admin-queries";
import { requireAdmin } from "@/lib/auth";
import { formatCurrency, formatPercent } from "@/lib/format";
import { getLeadStats } from "@/lib/leads/queries";
import { mailConfigOrNull } from "@/lib/mail/config";
import { createClient } from "@/lib/supabase/server";
import { InviteForm } from "./invite-form";
import { SitesOverview } from "./sites-overview";
import { TestMailForm } from "./test-mail-form";
import { UsersList } from "./users-list";

export const metadata = { title: "Kunden · Adovation Kundenportal" };

function Figure({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <dt className="text-muted text-xs">{label}</dt>
      <dd className={`text-sm tabular-nums ${strong ? "text-accent font-semibold" : "font-medium"}`}>
        {value}
      </dd>
    </div>
  );
}

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const { kunde, zugang } = await searchParams;
  const session = await requireAdmin();
  const supabase = await createClient();
  const [{ data: clients }, stats, admins] = await Promise.all([
    supabase.from("clients").select("id, name, slug, active").order("name"),
    getLeadStats(null),
    listPortalUsers({ role: "admin" }),
  ]);
  const byClient = new Map(stats.map((s) => [s.clientId, s]));
  const mail = mailConfigOrNull();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Kunden</h1>
          <p className="text-muted mt-1 text-sm">
            Alle Kunden mit ihren Leads und Aufträgen auf einen Blick.
          </p>
        </div>
        <Link href="/admin/clients/new" className={primaryButton}>
          + Neuer Kunde
        </Link>
      </div>

      {kunde === "geloescht" && (
        <p role="status" className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Der Kunde wurde mit allen Leads, Zugängen und Verbindungen gelöscht.
        </p>
      )}

      {(clients ?? []).length === 0 ? (
        <p className="text-muted rounded-3xl bg-white p-10 text-center text-sm">
          Noch keine Kunden angelegt. Legen Sie oben rechts den ersten Kunden an.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {(clients ?? []).map((c) => {
            const s = byClient.get(c.id);
            return (
              <li key={c.id} className="relative rounded-3xl border border-zinc-200/70 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <Link
                    href={`/admin/clients/${c.id}`}
                    className="text-base font-semibold tracking-tight after:absolute after:inset-0 after:rounded-3xl"
                  >
                    {c.name}
                  </Link>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      c.active ? "bg-emerald-50 text-emerald-800" : "bg-zinc-100 text-zinc-500"
                    }`}
                  >
                    {c.active ? "Aktiv" : "Pausiert"}
                  </span>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
                  <Figure label="Leads" value={String(s?.total ?? 0)} />
                  <Figure label="Neu" value={String(s?.newCount ?? 0)} strong={(s?.newCount ?? 0) > 0} />
                  <Figure label="Kontaktiert" value={formatPercent(s?.contacted ?? 0, s?.total ?? 0)} />
                  <Figure label="Aufträge" value={String(s?.won ?? 0)} />
                  <Figure label="Auftragswert" value={formatCurrency(s?.wonValue ?? 0)} />
                </dl>
              </li>
            );
          })}
        </ul>
      )}

      <SitesOverview />

      <Card
        title="Team Adovation"
        description="Diese Personen sind Admins: Sie sehen alle Kunden und Leads und können Kunden verwalten."
      >
        <div className="space-y-4">
          <UsersList users={admins} back="/admin" currentUserId={session.userId} notice={zugang} />
          <InviteForm clientId={null} role="admin" />
        </div>
      </Card>

      <Card
        title="E-Mail-Versand"
        description="Über diesen Weg bekommen Kunden die Nachricht über neue Leads und Erinnerungen."
      >
        {mail ? (
          <div className="space-y-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted text-xs">Absender</dt>
                <dd className="font-medium break-all">{mail.MAIL_FROM}</dd>
              </div>
              <div>
                <dt className="text-muted text-xs">Kopie aller Lead-Mails an</dt>
                <dd className="font-medium break-all">{mail.ADMIN_BCC_EMAIL}</dd>
              </div>
            </dl>
            <TestMailForm email={session.email} />
          </div>
        ) : (
          <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Noch nicht eingerichtet: Neue Leads werden gespeichert, aber niemand bekommt eine E-Mail. Es
            fehlen die Einstellungen <code>RESEND_API_KEY</code> und <code>ADMIN_BCC_EMAIL</code> in Vercel.
          </p>
        )}
      </Card>
    </div>
  );
}
