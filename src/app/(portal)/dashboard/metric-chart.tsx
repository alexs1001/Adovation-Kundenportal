"use client";

import { useState } from "react";
import { AnimatedValue } from "@/components/animated-value";
import { SegmentGroup } from "@/components/glider";
import { LineChart } from "@/components/line-chart";
import { Delta, segment } from "@/components/ui";
import type { ChartMetric } from "@/lib/dashboard/view";
import { formatMetric } from "@/lib/metrics";

/** The one big chart: pick a measure, compare it with the period before. */
export function MetricChart({
  metrics,
  labels,
  previousLabels,
  currentText,
  previousText,
}: {
  metrics: ChartMetric[];
  labels: string[];
  previousLabels: string[];
  currentText: string;
  previousText: string;
}) {
  const [selected, setSelected] = useState(metrics[0]!.key);
  // A measure can disappear with the period, e.g. visits have no hours.
  const metric = metrics.find((m) => m.key === selected) ?? metrics[0]!;

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div>
          <h2 className="text-muted text-[13px] leading-5 font-medium">{metric.label}</h2>
          <p className="mt-1 flex items-baseline gap-2.5">
            <span className="text-[1.75rem] leading-8 font-semibold tracking-[-0.03em]">
              <AnimatedValue value={metric.total} kind={metric.kind} />
            </span>
            {metric.delta && (
              <span className="text-[13px]">
                <Delta delta={metric.delta} />
              </span>
            )}
          </p>
        </div>
        <SegmentGroup label="Kennzahl im Verlauf">
          {metrics.map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={m.key === metric.key}
              onClick={() => setSelected(m.key)}
              className={segment(m.key === metric.key)}
            >
              {m.key === "leads" ? "Leads" : m.label}
            </button>
          ))}
        </SegmentGroup>
      </div>

      <div className="mt-6 flex-1">
        <LineChart
          labels={labels}
          current={metric.series}
          previous={metric.previousSeries}
          previousLabels={previousLabels}
          kind={metric.kind}
          unit={metric.label}
          height="h-48 sm:h-60"
        />
      </div>

      <div className="text-muted mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
        <span className="flex items-center gap-2">
          <span aria-hidden className="bg-accent h-0.5 w-3 rounded-full" /> {currentText}
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="bg-compare h-0.5 w-3 rounded-full" /> {previousText}
        </span>
      </div>
      <details className="mt-3 text-sm">
        <summary className="text-muted hover:text-ink w-fit text-xs transition-colors select-none">
          Zahlen als Tabelle
        </summary>
        <div className="mt-2 max-h-72 overflow-y-auto">
          <table className="w-full text-[13px]">
            <thead className="text-muted bg-surface sticky top-0 text-left text-xs">
              <tr>
                <th className="py-2 font-medium">Zeit</th>
                <th className="py-2 text-right font-medium">{metric.label}</th>
                <th className="py-2 text-right font-medium">Davor</th>
              </tr>
            </thead>
            <tbody>
              {labels.map((label, i) => (
                <tr key={label + i} className="border-line border-t">
                  <td className="py-1.5">{label}</td>
                  <td className="py-1.5 text-right tabular-nums">
                    {formatMetric(metric.series[i] ?? null, metric.kind)}
                  </td>
                  <td className="text-muted py-1.5 text-right tabular-nums">
                    {formatMetric(metric.previousSeries[i] ?? null, metric.kind)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
