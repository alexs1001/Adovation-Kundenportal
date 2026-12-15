import { formatCurrency } from "@/lib/format";
import { formatMonthLong, formatMonthShort } from "@/lib/reports/format";
import type { MonthRow } from "@/lib/reports/queries";

/**
 * Bar chart of leads per month (one series, so no legend). Each bar has a
 * tooltip and the numbers are also available as a table below.
 */
export function MonthlyChart({ months }: { months: MonthRow[] }) {
  const max = Math.max(1, ...months.map((m) => m.leads));
  const peak = months.reduce((best, m) => (m.leads > best.leads ? m : best), months[0]);
  const latest = months.at(-1);

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-zinc-100 px-3 pt-5 pb-2 sm:px-5">
        <div
          className="relative flex h-40 items-end gap-[2px]"
          role="img"
          aria-label="Leads pro Monat, letzte 12 Monate"
        >
          {/* recessive guide line at the maximum */}
          <div className="absolute inset-x-0 top-0 border-t border-dashed border-zinc-200" aria-hidden />
          <span className="text-muted absolute -top-4 right-0 text-[11px] tabular-nums" aria-hidden>
            {max}
          </span>
          {months.map((m) => {
            const label = `${formatMonthLong(m.month)}: ${m.leads} Leads, ${m.won} Aufträge (${formatCurrency(m.wonValue)})`;
            const showValue = m === peak || m === latest;
            return (
              <div key={m.month} className="group relative flex h-full flex-1 items-end" title={label}>
                <div
                  className="bg-accent w-full rounded-t-[4px] transition-opacity group-hover:opacity-80"
                  style={{ height: m.leads > 0 ? `${Math.max(2, (m.leads / max) * 100)}%` : "1px" }}
                />
                {showValue && m.leads > 0 && (
                  <span
                    className="absolute inset-x-0 text-center text-[11px] font-medium tabular-nums"
                    style={{ bottom: `calc(${(m.leads / max) * 100}% + 2px)` }}
                  >
                    {m.leads}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-1.5 flex gap-[2px] border-t border-zinc-200 pt-1.5" aria-hidden>
          {months.map((m) => (
            <span key={m.month} className="text-muted flex-1 text-center text-[11px]">
              {formatMonthShort(m.month)}
            </span>
          ))}
        </div>
      </div>

      <details className="text-sm">
        <summary className="text-muted cursor-pointer select-none">Zahlen als Tabelle</summary>
        <table className="mt-2 w-full max-w-md text-sm">
          <thead className="text-muted text-left text-xs">
            <tr>
              <th className="py-1 font-medium">Monat</th>
              <th className="py-1 text-right font-medium">Leads</th>
              <th className="py-1 text-right font-medium">Aufträge</th>
              <th className="py-1 text-right font-medium">Auftragswert</th>
            </tr>
          </thead>
          <tbody>
            {[...months].reverse().map((m) => (
              <tr key={m.month} className="border-t border-zinc-100">
                <td className="py-1">{formatMonthLong(m.month)}</td>
                <td className="py-1 text-right tabular-nums">{m.leads}</td>
                <td className="py-1 text-right tabular-nums">{m.won}</td>
                <td className="py-1 text-right tabular-nums">{formatCurrency(m.wonValue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
