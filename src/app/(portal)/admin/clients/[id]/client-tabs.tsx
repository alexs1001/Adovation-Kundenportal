import Link from "next/link";

const TABS = [
  { key: "overview", label: "Übersicht", suffix: "" },
  { key: "performance", label: "Page-Performance", suffix: "/performance" },
] as const;

/** Sub pages of a client in the admin area. */
export function ClientTabs({ clientId, active }: { clientId: string; active: (typeof TABS)[number]["key"] }) {
  return (
    <nav aria-label="Bereiche des Kunden" className="flex gap-1 overflow-x-auto border-b border-zinc-200">
      {TABS.map((tab) => {
        const current = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={`/admin/clients/${clientId}${tab.suffix}`}
            aria-current={current ? "page" : undefined}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition ${
              current
                ? "border-zinc-900 text-zinc-900"
                : "text-muted border-transparent hover:border-zinc-300 hover:text-zinc-900"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
