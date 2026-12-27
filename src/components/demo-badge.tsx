/** Always in view in the demo: what this is, and the way out. */
export function DemoBadge() {
  return (
    <form
      action="/auth/signout"
      method="post"
      className="border-line-strong bg-surface flex h-8 items-center rounded-full border text-xs font-medium"
    >
      <span className="flex items-center gap-1.5 pr-2 pl-3 whitespace-nowrap max-[22.5rem]:hidden">
        <span aria-hidden className="bg-accent size-1.5 rounded-full" />
        <span>
          Demo<span className="hidden xl:inline"> mit erfundenen Daten</span>
        </span>
      </span>
      <button
        type="submit"
        className="border-line text-muted hover:text-ink h-full border-l pr-3 pl-2 transition-colors max-[22.5rem]:border-l-0 max-[22.5rem]:pl-3"
      >
        Beenden
      </button>
    </form>
  );
}
