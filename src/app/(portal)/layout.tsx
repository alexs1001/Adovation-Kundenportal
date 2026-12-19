import Image from "next/image";
import Link from "next/link";
import { NavLinks } from "@/components/nav-links";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Every page here depends on the logged-in user, so there is no static shell to prerender.
export const instant = false;

export default async function PortalLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();
  const admin = session.profile.role === "admin";
  // Clients only see the page performance tab once Adovation has set up a tracked site for them.
  let performance = false;
  if (!admin) {
    const supabase = await createClient();
    const { count } = await supabase.from("tracking_sites").select("id", { count: "exact", head: true });
    performance = (count ?? 0) > 0;
  }

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 border-b border-zinc-200/60 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:gap-5 sm:px-6">
          <Link href="/" aria-label="Startseite" className="shrink-0">
            <Image
              src="/adovation-logo.png"
              alt="adovation."
              width={1063}
              height={226}
              className="h-auto w-24"
            />
          </Link>
          <NavLinks admin={admin} performance={performance} />
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="text-muted rounded-full px-3 py-1.5 text-sm hover:bg-zinc-100 hover:text-zinc-900"
            >
              Abmelden
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-10">{children}</main>
      <footer className="text-muted mx-auto w-full max-w-5xl px-4 pb-8 text-xs sm:px-6">
        Angemeldet als {session.email}
        {session.clientName ? ` · ${session.clientName}` : admin ? " · Adovation (Admin)" : ""}
        {" · "}
        <Link href="/konto" className="underline-offset-2 hover:text-zinc-900 hover:underline">
          {session.hasPassword ? "Passwort ändern" : "Passwort festlegen"}
        </Link>
      </footer>
    </div>
  );
}
