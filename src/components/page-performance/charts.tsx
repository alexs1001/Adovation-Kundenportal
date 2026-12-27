import type { BreakdownRow, FunnelStage } from "@/lib/tracking/performance";
import { formatInt, formatRate } from "./format";

/** Horizontal funnel: one bar per stage (share of visitors), drop-off between stages. */
export function FunnelChart({ stages }: { stages: FunnelStage[] }) {
  return (
    <ol aria-label="Funnel der Schritte">
      {stages.map((s, i) => (
        <li key={s.label}>
          {i > 0 && (
            <p className="text-muted border-line-strong my-1 ml-2 border-l py-1.5 pl-4 text-xs">
              {s.dropOff === null ? "–" : `${formatRate(s.dropOff)} Absprung`}
            </p>
          )}
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium">{s.label}</span>
            <span className="font-semibold tabular-nums">
              {formatInt(s.count)}
              {i > 0 && (
                <span className="text-muted ml-2 inline-block w-12 text-right text-xs font-normal">
                  {formatRate(s.ofFirst)}
                </span>
              )}
            </span>
          </div>
          <div className="bg-press mt-1.5 h-2 rounded-full" title={`${s.label}: ${formatInt(s.count)}`}>
            <div
              className="animate-grow-x bg-accent h-full origin-left rounded-full"
              style={{
                width: s.count > 0 ? `${Math.max(1, s.ofFirst * 100)}%` : "0%",
                animationDelay: `${i * 80}ms`,
              }}
            />
          </div>
        </li>
      ))}
    </ol>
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
    <div className="border-line overflow-x-auto rounded-xl border">
      <table className="w-full table-fixed text-sm">
        <thead className="text-muted bg-subtle text-left text-xs">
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
        <tbody className="divide-line divide-y">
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
