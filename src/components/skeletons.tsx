import { surface } from "./ui";

/** Placeholders shaped like the page that follows. Shown only when a page takes a moment. */
function PageSkeleton({ label = "Wird geladen", children }: { label?: string; children: React.ReactNode }) {
  return (
    <div role="status" className="animate-fade space-y-6 [animation-delay:120ms]">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export function HeaderSkeleton({ actions = false }: { actions?: boolean }) {
  return (
    <div aria-hidden className="flex items-end justify-between gap-6">
      <div>
        <div className="skeleton h-7 w-40" />
        <div className="skeleton mt-2.5 h-3.5 w-64 max-w-full opacity-60" />
      </div>
      {actions && <div className="skeleton hidden h-9 w-40 rounded-lg sm:block" />}
    </div>
  );
}

export function RowsSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div aria-hidden className={`${surface} divide-line divide-y overflow-hidden`}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-[4.25rem] items-center gap-3 px-4 md:px-5">
          <div className="skeleton size-9 rounded-lg max-sm:hidden" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3.5" style={{ width: `${[34, 26, 40, 30][i % 4]}%` }} />
            <div className="skeleton h-3 w-1/5 opacity-60" />
          </div>
          <div className="skeleton h-5.5 w-20" />
          <div className="skeleton size-9 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export const ListPageSkeleton = () => (
  <PageSkeleton>
    <HeaderSkeleton actions />
    <div aria-hidden className="space-y-4">
      <div className="skeleton h-9 w-full max-w-xl rounded-lg" />
      <div className="skeleton h-10 w-full rounded-lg opacity-60" />
    </div>
    <RowsSkeleton />
  </PageSkeleton>
);

export const BoardSkeleton = () => (
  <PageSkeleton>
    <HeaderSkeleton actions />
    <div aria-hidden className="skeleton h-10 w-full rounded-lg opacity-60" />
    <div aria-hidden className="flex gap-3 overflow-hidden">
      {[4, 3, 2, 3].map((cards, i) => (
        <div
          key={i}
          className="bg-subtle dark:bg-canvas/60 h-[62dvh] w-[82%] shrink-0 space-y-2 rounded-2xl p-2 pt-12 sm:w-72 xl:w-auto xl:flex-1"
        >
          {Array.from({ length: cards }, (_, j) => (
            <div key={j} className="skeleton h-28 rounded-xl" />
          ))}
        </div>
      ))}
    </div>
  </PageSkeleton>
);

export const LeadSkeleton = () => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div aria-hidden className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="skeleton h-12 rounded-lg" />
          <div className="skeleton h-12 rounded-lg opacity-60" />
        </div>
        <div className={`${surface} h-56`} />
        <div className={`${surface} h-64`} />
      </div>
      <div className={`${surface} h-96`} />
    </div>
  </PageSkeleton>
);

export const ReportSkeleton = () => (
  <PageSkeleton>
    <HeaderSkeleton />
    <div aria-hidden className="skeleton h-9 w-full max-w-2xl rounded-lg" />
    <div aria-hidden className={`${surface} h-64 p-7`}>
      <div className="skeleton h-3.5 w-40" />
      <div className="skeleton mt-4 h-9 w-52" />
    </div>
    <div aria-hidden className={`${surface} h-80`} />
  </PageSkeleton>
);
