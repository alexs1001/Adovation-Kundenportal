import { formatCurrency } from "@/lib/format";
import { formatMonthLong, formatMonthShort } from "@/lib/reports/format";
import type { MonthRow } from "@/lib/reports/queries";

/**
 * Bar chart of leads per month (one series, so no legend). Each bar has a
 * tooltip on hover and focus; the numbers are also available as a table below.
 */
export function MonthlyChart({ months }: { months: MonthRow[] }) {
  const max = Math.max(1, ...months.map((m) => m.leads));
  const peak = months.reduce((best, m) => (m.leads > best.leads ? m : best), months[0]);
  const latest = months.at(-1);

  return (
    <div className="space-y-4">
      <div>
        <ul
          className="border-line-strong flex h-52 items-end border-b pt-6"
          aria-label="Verlauf der letzten 12 Monate"
        >
          {months.map((m, i) => {
            const showValue = (m === peak || m === latest) && m.leads > 0;
            const edge = i < 2 ? "left-0" : i > months.length - 3 ? "right-0" : "left-1/2 -translate-x-1/2";
            return (
              <li key={m.month} className="flex h-full flex-1">
                <div
                  tabIndex={0}
                  role="img"
                  className="group relative flex h-full flex-1 items-end justify-center rounded-sm"
                  aria-label={`${formatMonthLong(m.month)}: ${m.leads} Leads, ${m.won} Aufträge, ${formatCurrency(m.wonValue)}`}
                >
                  <div
                    className="animate-grow-y bg-accent relative w-full max-w-6 origin-bottom rounded-t-[4px] opacity-90 transition-opacity group-hover:opacity-100 max-sm:mx-[3px]"
                    style={{
                      height: m.leads > 0 ? `${Math.max(2, (m.leads / max) * 100)}%` : "0",
                      animationDelay: `${i * 30}ms`,
                    }}
                  >
                    {showValue && (
                      <span
                        aria-hidden
                        className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-semibold group-hover:opacity-0"
                      >
                        {m.leads}
                      </span>
                    )}
                  </div>
                  <div
                    aria-hidden
                    className={`bg-panel pointer-events-none invisible absolute -top-6 z-10 rounded-lg px-3 py-2 text-xs whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:visible group-hover:opacity-100 group-focus:visible group-focus:opacity-100 ${edge}`}
                  >
                    <span className="block text-sm font-semibold">{m.leads} Leads</span>
                    <span className="text-panel-muted">
                      {formatMonthLong(m.month)} · {m.won} Aufträge
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-2 flex" aria-hidden>
          {months.map((m) => (
            <span key={m.month} className="text-muted flex-1 text-center text-[11px]">
              {formatMonthShort(m.month)}
            </span>
          ))}
        </div>
      </div>

      <details className="text-sm">
        <summary className="text-muted hover:text-ink w-fit text-xs transition-colors select-none">
          Zahlen als Tabelle
        </summary>
        <table className="mt-3 w-full text-sm">
          <thead className="text-muted text-left text-xs">
            <tr>
              <th className="py-1.5 font-medium">Monat</th>
              <th className="py-1.5 text-right font-medium">Leads</th>
              <th className="py-1.5 text-right font-medium">Aufträge</th>
              <th className="py-1.5 text-right font-medium">Auftragswert</th>
            </tr>
          </thead>
          <tbody>
            {[...months].reverse().map((m) => (
              <tr key={m.month} className="border-line border-t">
                <td className="py-1.5">{formatMonthLong(m.month)}</td>
                <td className="py-1.5 text-right tabular-nums">{m.leads}</td>
                <td className="py-1.5 text-right tabular-nums">{m.won}</td>
                <td className="py-1.5 text-right tabular-nums">{formatCurrency(m.wonValue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
