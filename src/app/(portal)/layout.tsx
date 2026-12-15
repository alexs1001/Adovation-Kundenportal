import Image from "next/image";
import Link from "next/link";
import { requireSession } from "@/lib/auth";

// Every page here depends on the logged-in user, so there is no static shell to prerender.
export const instant = false;

export default async function PortalLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();
  const admin = session.profile.role === "admin";

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 border-b border-zinc-100 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3 sm:px-6">
          <Link href="/" aria-label="Startseite" className="shrink-0">
            <Image
              src="/adovation-logo.png"
              alt="adovation."
              width={1063}
              height={226}
              className="h-auto w-24"
            />
          </Link>
          <nav className="flex flex-1 items-center gap-1 text-sm">
            <Link href="/leads" className="rounded-lg px-3 py-1.5 font-medium hover:bg-zinc-100">
              Leads
            </Link>
            <Link href="/reports" className="rounded-lg px-3 py-1.5 font-medium hover:bg-zinc-100">
              Auswertung
            </Link>
            {admin && (
              <Link href="/admin" className="rounded-lg px-3 py-1.5 font-medium hover:bg-zinc-100">
                Kunden
              </Link>
            )}
          </nav>
          <form action="/auth/signout" method="post">
            <button type="submit" className="text-muted rounded-lg px-3 py-1.5 text-sm hover:bg-zinc-100">
              Abmelden
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      <footer className="text-muted mx-auto w-full max-w-5xl px-4 pb-8 text-xs sm:px-6">
        Angemeldet als {session.email}
        {session.clientName ? ` · ${session.clientName}` : admin ? " · Admin" : ""}
      </footer>
    </div>
  );
}
