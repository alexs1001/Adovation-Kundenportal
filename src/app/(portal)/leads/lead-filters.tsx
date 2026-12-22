"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/icons";
import { controlClass, inputClass, segment, segmentGroup } from "@/components/ui";
import { LEAD_STATUSES, STATUS_LABELS } from "@/lib/leads/constants";
import { filtersToHref, type FilterValues, type LeadView } from "@/lib/leads/filter-href";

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

/** Filters of the lead list and the board. Every change applies immediately, no submit button. */
export function LeadFilters({
  initial,
  admin,
  clients,
  view = "list",
}: {
  initial: FilterValues;
  admin: boolean;
  clients: { id: string; name: string }[];
  /** The board has a column per status, so it goes without the status filter. */
  view?: LeadView;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filters, setFilters] = useState(initial);
  const [q, setQ] = useState(initial.q);
  const first = useRef(true);

  const apply = (next: FilterValues) => {
    setFilters(next);
    startTransition(() => router.replace(filtersToHref(next, 1, view), { scroll: false }));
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
    <div className="space-y-3" role="search" data-tour="lead-filters" aria-busy={pending}>
      {view === "list" && (
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className={`${segmentGroup} max-w-none`} aria-label="Status">
            {STATUS_CHIPS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-pressed={filters.status === c.value}
                onClick={() => apply({ ...filters, status: c.value })}
                className={segment(filters.status === c.value)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-64">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name, Telefon oder PLZ suchen"
            aria-label="Suche"
            className={`${inputClass} pl-10`}
          />
          <Icon
            name="search"
            className="text-muted pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2"
          />
        </div>
        <select
          value={filters.period}
          onChange={(e) => apply({ ...filters, period: e.target.value as FilterValues["period"] })}
          aria-label="Zeitraum"
          className={`${controlClass} flex-1 sm:flex-none`}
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
              className={`${controlClass} min-w-0 flex-1 sm:max-w-56 sm:flex-none`}
            >
              <option value="">Alle Kunden</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 px-1 py-2 text-sm">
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
