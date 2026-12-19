import type { BreakdownRow, DayPoint, FunnelStage } from "@/lib/tracking/performance";
import { formatDay, formatInt, formatRate } from "./format";

/** Horizontal funnel: one bar per stage (share of visitors), drop-off between stages. */
export function FunnelChart({ stages }: { stages: FunnelStage[] }) {
  return (
    <ol className="space-y-1" aria-label="Funnel der Schritte">
      {stages.map((s, i) => (
        <li key={s.label}>
          {i > 0 && (
            <p className="text-muted py-1 pl-1 text-xs">
              <span aria-hidden>↓ </span>
              {s.dropOff === null ? "–" : `${formatRate(s.dropOff)} Absprung`}
            </p>
          )}
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium">{s.label}</span>
            <span className="tabular-nums">
              {formatInt(s.count)}
              {i > 0 && <span className="text-muted ml-2 text-xs">{formatRate(s.ofFirst)}</span>}
            </span>
          </div>
          <div className="mt-1 h-3 rounded-full bg-zinc-100" title={`${s.label}: ${formatInt(s.count)}`}>
            <div
              className="bg-accent h-3 rounded-full"
              style={{ width: s.count > 0 ? `${Math.max(1.5, s.ofFirst * 100)}%` : "0%" }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Bars per day for one measure. Hover shows the exact value; a table is available below. */
export function DailyChart({
  points,
  value,
  label,
}: {
  points: DayPoint[];
  value: (p: DayPoint) => number;
  label: string;
}) {
  const max = Math.max(1, ...points.map(value));
  const ticks = new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]);
  return (
    <div className="rounded-2xl border border-zinc-100 px-3 pt-5 pb-2 sm:px-5">
      <div className="relative flex h-32 items-end gap-px" role="img" aria-label={`${label} pro Tag`}>
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-zinc-200" aria-hidden />
        <span className="text-muted absolute -top-4 right-0 text-[11px] tabular-nums" aria-hidden>
          {formatInt(max)}
        </span>
        {points.map((p) => {
          const v = value(p);
          return (
            <div
              key={p.day}
              className="group relative flex h-full flex-1 items-end"
              title={`${formatDay(p.day)}: ${formatInt(v)} ${label}`}
            >
              <div
                className="bg-accent w-full rounded-t-[3px] transition-opacity group-hover:opacity-75"
                style={{ height: v > 0 ? `${Math.max(2, (v / max) * 100)}%` : "1px" }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex border-t border-zinc-200 pt-1.5" aria-hidden>
        {points.map((p, i) => (
          <span
            key={p.day}
            className={`text-muted flex-1 text-[11px] whitespace-nowrap ${
              i === 0 ? "text-left" : i === points.length - 1 ? "text-right" : "text-center"
            }`}
          >
            {ticks.has(i) ? formatDay(p.day) : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

export function BreakdownTable({
  title,
  rows,
  withBooking,
}: {
  title: string;
  rows: BreakdownRow[];
  withBooking: boolean;
}) {
  const goal = (r: BreakdownRow) => (withBooking ? r.bookings : r.formSubmits);
  return (
    <div className="overflow-x-auto rounded-2xl border border-zinc-100">
      <table className="w-full table-fixed text-sm">
        <thead className="text-muted bg-zinc-50 text-left text-xs">
          <tr>
            <th className="w-1/2 px-3 py-2.5 font-medium sm:w-2/5 sm:px-4">{title}</th>
            <th className="px-3 py-2.5 text-right font-medium sm:px-4">Besucher</th>
            <th className="hidden px-3 py-2.5 text-right font-medium sm:table-cell sm:px-4">Formulare</th>
            {withBooking && (
              <th className="hidden px-3 py-2.5 text-right font-medium sm:table-cell sm:px-4">Buchungen</th>
            )}
            <th className="px-3 py-2.5 text-right font-medium sm:px-4">Conversion</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="truncate px-3 py-2.5 sm:px-4" title={r.label}>
                {r.label}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums sm:px-4">{formatInt(r.visits)}</td>
              <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell sm:px-4">
                {formatInt(r.formSubmits)}
              </td>
              {withBooking && (
                <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell sm:px-4">
                  {formatInt(r.bookings)}
                </td>
              )}
              <td className="px-3 py-2.5 text-right font-medium tabular-nums sm:px-4">
                {r.visits > 0 ? formatRate(goal(r) / r.visits) : "–"}
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={withBooking ? 5 : 4} className="text-muted px-4 py-5 text-center">
                Keine Besuche im Zeitraum.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
