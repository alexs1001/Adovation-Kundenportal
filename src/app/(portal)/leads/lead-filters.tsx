"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { LEAD_STATUSES, STATUS_LABELS } from "@/lib/leads/constants";
import { filtersToHref, type FilterValues } from "@/lib/leads/filter-href";

const PERIODS: { value: FilterValues["period"]; label: string }[] = [
  { value: "all", label: "Gesamter Zeitraum" },
  { value: "7", label: "Letzte 7 Tage" },
  { value: "30", label: "Letzte 30 Tage" },
  { value: "month", label: "Dieser Monat" },
];

const STATUS_CHIPS: { value: FilterValues["status"]; label: string }[] = [
  { value: "open", label: "Offen" },
  ...LEAD_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })),
  { value: "all", label: "Alle" },
];

const control =
  "rounded-full border border-zinc-200 bg-white px-3.5 py-2 text-sm outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/15";

/** Lead list filters. Every change applies immediately, no submit button. */
export function LeadFilters({
  initial,
  admin,
  clients,
}: {
  initial: FilterValues;
  admin: boolean;
  clients: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filters, setFilters] = useState(initial);
  const [q, setQ] = useState(initial.q);
  const first = useRef(true);

  const apply = (next: FilterValues) => {
    setFilters(next);
    startTransition(() => router.replace(filtersToHref(next), { scroll: false }));
  };

  // Search applies shortly after typing stops.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => apply({ ...filters, q: q.trim() }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="space-y-3" role="search" aria-busy={pending}>
      <div className="relative">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Suchen nach Name, Telefon oder PLZ"
          aria-label="Suche"
          className={`${control} w-full py-2.5 pl-10`}
        />
        <svg
          aria-hidden
          viewBox="0 0 20 20"
          className="text-muted pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="9" cy="9" r="6" />
          <path d="m14 14 4 4" strokeLinecap="round" />
        </svg>
      </div>

      <div
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
        aria-label="Status"
      >
        {STATUS_CHIPS.map((c) => {
          const active = filters.status === c.value;
          return (
            <button
              key={c.value}
              type="button"
              aria-pressed={active}
              onClick={() => apply({ ...filters, status: c.value })}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                active
                  ? "bg-zinc-900 text-white"
                  : "bg-white text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-50"
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={filters.period}
          onChange={(e) => apply({ ...filters, period: e.target.value as FilterValues["period"] })}
          aria-label="Zeitraum"
          className={control}
        >
          {PERIODS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        {admin && (
          <>
            <select
              value={filters.clientId ?? ""}
              onChange={(e) => apply({ ...filters, clientId: e.target.value || null })}
              aria-label="Kunde"
              className={control}
            >
              <option value="">Alle Kunden</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 px-1 text-sm">
              <input
                type="checkbox"
                checked={filters.showTests}
                onChange={(e) => apply({ ...filters, showTests: e.target.checked })}
                className="accent-accent size-4"
              />
              Test-Leads zeigen
            </label>
          </>
        )}
        {pending && <span className="text-muted text-xs">Wird geladen …</span>}
      </div>
    </div>
  );
}
