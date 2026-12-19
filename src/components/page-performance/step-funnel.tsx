import Link from "next/link";
import { Card } from "@/components/ui";
import type { Dimension } from "@/lib/tracking/performance";
import { formatSeconds, type FunnelStep, type SegmentFunnel } from "@/lib/tracking/steps";
import { formatInt, formatRate } from "./format";

const KIND_HINT: Record<FunnelStep["kind"], string | null> = {
  page: null,
  form_submit: "Ereignis",
  booking: "Ziel",
};

/** Every step of the funnel with reach, drop-off and time; the bottleneck is highlighted. */
export function StepFunnel({ steps }: { steps: FunnelStep[] }) {
  const bottleneck = steps.find((s) => s.bottleneck);
  const first = steps[0];
  return (
    <Card
      title="Schritte im Detail"
      description="Jeder Schritt in der Reihenfolge, in der Besucher ihn erreichen. „Abgesprungen“ zählt Besucher, für die dieser Schritt der letzte war."
    >
      <div className="space-y-4">
        {bottleneck && (
          <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950" role="status">
            <strong className="font-semibold">Größter Engpass: {bottleneck.label}.</strong>{" "}
            {formatRate(bottleneck.dropOff)} der Besucher, die diesen Schritt erreichen, springen hier ab (
            {formatInt(bottleneck.ended)} von {formatInt(bottleneck.visits)}).
            {first && first.dropOff !== null && (
              <span className="block text-amber-900/80">
                Auf der ersten Seite ({first.label}) springen {formatRate(first.dropOff)} direkt wieder ab.
              </span>
            )}
          </p>
        )}
        <ol className="space-y-2">
          {steps.map((s, i) => (
            <li
              key={s.key}
              className={`rounded-2xl px-4 py-3 ${s.bottleneck ? "bg-amber-50 ring-1 ring-amber-300" : "bg-zinc-50"}`}
            >
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 text-sm font-medium">
                  <span className="text-muted mr-2 tabular-nums">{i + 1}.</span>
                  <span className="break-words">{s.label}</span>
                  {KIND_HINT[s.kind] && (
                    <span className="text-muted ml-2 text-xs font-normal">{KIND_HINT[s.kind]}</span>
                  )}
                  {s.bottleneck && (
                    <span className="ml-2 rounded-full bg-amber-200 px-2 py-0.5 text-xs font-medium text-amber-950">
                      Größter Engpass
                    </span>
                  )}
                </p>
                <p className="shrink-0 text-sm tabular-nums">
                  {formatInt(s.visits)}
                  <span className="text-muted ml-1.5 text-xs">{formatRate(s.ofStart)}</span>
                </p>
              </div>
              <div
                className="mt-1.5 h-2 rounded-full bg-white"
                title={`${s.label}: ${formatInt(s.visits)} Besucher`}
              >
                <div
                  className="bg-accent h-2 rounded-full"
                  style={{ width: s.visits > 0 ? `${Math.max(1.5, s.ofStart * 100)}%` : "0%" }}
                />
              </div>
              <dl className="text-muted mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                {s.dropOff !== null ? (
                  <>
                    <div>
                      <dt className="inline">Weiter: </dt>
                      <dd className="inline font-medium text-zinc-800 tabular-nums">
                        {formatRate(1 - s.dropOff)}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline">Abgesprungen: </dt>
                      <dd
                        className={`inline font-medium tabular-nums ${s.bottleneck ? "text-amber-800" : "text-zinc-800"}`}
                      >
                        {formatInt(s.ended)} ({formatRate(s.dropOff)})
                      </dd>
                    </div>
                  </>
                ) : (
                  <div>Ziel erreicht</div>
                )}
                {s.avgSeconds !== null && (
                  <div>
                    <dt className="inline">Ø Zeit bis zum nächsten Schritt: </dt>
                    <dd className="inline font-medium text-zinc-800 tabular-nums">
                      {formatSeconds(s.avgSeconds)} Min.
                    </dd>
                  </div>
                )}
              </dl>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}

const DIMENSIONS: { value: Dimension; label: string }[] = [
  { value: "device", label: "Gerät" },
  { value: "source", label: "Quelle" },
  { value: "variant", label: "A/B-Variante" },
];

/** Reach of every step per segment, to see where e.g. phone visitors fall behind. */
export function SegmentComparison({
  steps,
  segments,
  dimension,
  hrefFor,
  withVariant,
}: {
  steps: FunnelStep[];
  segments: SegmentFunnel[];
  dimension: Dimension;
  hrefFor: (d: Dimension) => string;
  withVariant: boolean;
}) {
  const dims = DIMENSIONS.filter((d) => withVariant || d.value !== "variant");
  return (
    <Card
      title="Funnel im Vergleich"
      description="Anteil der Besucher je Gruppe, die den Schritt erreichen. So sehen Sie, ob z. B. Handy-Besucher an einer bestimmten Stelle hängen bleiben."
    >
      <div className="space-y-4">
        <div className="flex gap-1 overflow-x-auto" aria-label="Vergleichen nach">
          {dims.map((d) => (
            <Link
              key={d.value}
              href={hrefFor(d.value)}
              scroll={false}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                d.value === dimension
                  ? "bg-zinc-900 text-white"
                  : "bg-zinc-100 text-zinc-600 hover:text-zinc-900"
              }`}
            >
              {d.label}
            </Link>
          ))}
        </div>
        <div className="overflow-x-auto rounded-2xl border border-zinc-100">
          <table className="w-full text-sm">
            <thead className="text-muted bg-zinc-50 text-left text-xs">
              <tr>
                <th className="px-3 py-2.5 font-medium sm:px-4">Schritt</th>
                {segments.map((seg) => (
                  <th key={seg.key} className="px-3 py-2.5 text-right font-medium sm:px-4">
                    <span className="block max-w-[9rem] truncate" title={seg.label}>
                      {seg.label}
                    </span>
                    <span className="font-normal">{formatInt(seg.visits)} Besucher</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {steps.map((s) => {
                const values = segments.map((seg) => seg.reach.get(s.key) ?? 0);
                const best = Math.max(...values);
                return (
                  <tr key={s.key}>
                    <td className="max-w-[12rem] truncate px-3 py-2.5 sm:px-4" title={s.label}>
                      {s.label}
                    </td>
                    {values.map((v, i) => (
                      <td
                        key={segments[i]!.key}
                        className={`px-3 py-2.5 text-right tabular-nums sm:px-4 ${
                          segments.length > 1 && v === best && v > 0 ? "font-semibold" : ""
                        }`}
                      >
                        {formatRate(v)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}
