import { surface, tileGrid } from "@/components/ui";

/** Placeholders with the size of what follows, so nothing jumps when the data arrives. */
export function OverviewSkeleton() {
  return (
    <div aria-hidden className={`${tileGrid} @4xl:grid-cols-5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="bg-surface h-[9.25rem] p-4 sm:px-5 last:@max-4xl:col-span-2">
          <div className="skeleton h-3.5 w-24" />
          <div className="skeleton mt-3 h-6 w-16" />
          <div className="skeleton mt-6 h-7 w-full opacity-60" />
        </div>
      ))}
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <div aria-hidden className="min-h-[25rem]">
      <div className="skeleton h-3.5 w-20" />
      <div className="skeleton mt-3 h-7 w-24" />
      <div className="skeleton mt-8 h-56 w-full opacity-60" />
    </div>
  );
}

/** As tall as "Handlungsbedarf" with a full list. */
export function AttentionSkeleton() {
  return (
    <div aria-hidden className={`${surface} h-full min-h-[25rem] p-5 sm:p-6`}>
      <div className="skeleton h-4 w-32" />
      <RowsSkeleton />
    </div>
  );
}

export function RowsSkeleton() {
  return (
    <div aria-hidden className="mt-6 space-y-6">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3.5 w-2/5" />
            <div className="skeleton h-3 w-3/5 opacity-60" />
          </div>
          <div className="skeleton size-9 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export function FiguresSkeleton() {
  return (
    <div aria-hidden className="divide-line flex flex-1 flex-col divide-y">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="flex min-h-[6.5rem] flex-1 flex-col justify-center">
          <div className="skeleton h-3.5 w-24" />
          <div className="skeleton mt-3 h-6 w-20" />
          <div className="skeleton mt-3 h-3 w-40 opacity-60" />
        </div>
      ))}
    </div>
  );
}
