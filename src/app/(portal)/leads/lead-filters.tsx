"use client";

import { useEffect, useState } from "react";
import { SegmentGroup } from "@/components/glider";
import { Icon } from "@/components/icons";
import { usePendingNavigation } from "@/components/pending";
import { inputClass, segment, selectClass } from "@/components/ui";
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
  const { navigate, pending } = usePendingNavigation();
  const [filters, setFilters] = useState(initial);
  const [q, setQ] = useState(initial.q);
  /** Search word the URL has or is about to get. */
  const [applied, setApplied] = useState(initial.q);

  // Back button or a link with other filters: follow the URL, but not while it still catches up.
  const url = filtersToHref(initial, 1, view);
  const [seen, setSeen] = useState(url);
  if (seen !== url && !pending) {
    setSeen(url);
    setFilters(initial);
    if (initial.q !== applied) {
      setQ(initial.q);
      setApplied(initial.q);
    }
  }

  const apply = (next: FilterValues) => {
    setFilters(next);
    setApplied(next.q);
    navigate(filtersToHref(next, 1, view));
  };

  // Search applies shortly after typing stops.
  useEffect(() => {
    if (q.trim() === applied) return;
    const t = setTimeout(() => apply({ ...filters, q: q.trim() }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="space-y-3" role="search" data-tour="lead-filters">
      {view === "list" && (
        <SegmentGroup label="Status">
          {STATUS_CHIPS.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-pressed={filters.status === c.value}
              onClick={() => apply({ ...filters, q: q.trim(), status: c.value })}
              className={segment(filters.status === c.value)}
            >
              {c.label}
            </button>
          ))}
        </SegmentGroup>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-full sm:basis-64">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name, Telefon oder PLZ suchen"
            aria-label="Suche"
            className={`${inputClass} pl-9.5`}
          />
          <Icon
            name="search"
            className={`pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 transition-colors ${
              pending ? "text-accent-text animate-pulse" : "text-muted"
            }`}
          />
        </div>
        <select
          value={filters.period}
          onChange={(e) => apply({ ...filters, period: e.target.value as FilterValues["period"] })}
          aria-label="Zeitraum"
          className={`${selectClass} flex-1 sm:flex-none`}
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
              className={`${selectClass} min-w-0 flex-1 sm:max-w-56 sm:flex-none`}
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
                className="switch"
              />
              Test-Leads zeigen
            </label>
          </>
        )}
      </div>
    </div>
  );
}
