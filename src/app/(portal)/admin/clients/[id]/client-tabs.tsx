import Link from "next/link";

const TABS = [
  { key: "overview", label: "Übersicht", suffix: "" },
  { key: "campaigns", label: "Kampagnen", suffix: "/campaigns" },
  { key: "website", label: "Website", suffix: "/website" },
] as const;

/** Sub pages of a client in the admin area. */
export function ClientTabs({ clientId, active }: { clientId: string; active: (typeof TABS)[number]["key"] }) {
  return (
    <nav aria-label="Bereiche des Kunden" className="border-line flex gap-1 overflow-x-auto border-b">
      {TABS.map((tab) => {
        const current = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={`/admin/clients/${clientId}${tab.suffix}`}
            aria-current={current ? "page" : undefined}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
              current
                ? "border-ink text-ink"
                : "text-muted hover:border-line-strong hover:text-ink border-transparent"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Whether the client has this area in the menu, and where to change it. */
export function Booked({ clientId, booked }: { clientId: string; booked: boolean }) {
  return (
    <p className="text-muted text-sm">
      <span
        aria-hidden
        className={`mr-1.5 inline-block size-2 rounded-full ${booked ? "bg-ok" : "bg-line-strong"}`}
      />
      {booked ? "Der Kunde sieht diesen Bereich in seinem Menü." : "Nur Sie sehen diesen Bereich."}{" "}
      <Link href={`/admin/clients/${clientId}`} className="hover:text-ink underline underline-offset-2">
        Unter „Übersicht“ ändern
      </Link>
    </p>
  );
}
