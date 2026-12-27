import Link from "next/link";
import { SegmentGroup } from "@/components/glider";
import { Icon } from "@/components/icons";
import { segment } from "@/components/ui";
import { filtersToHref, type FilterValues, type LeadView } from "@/lib/leads/filter-href";

const VIEWS: { view: LeadView; label: string }[] = [
  { view: "list", label: "Liste" },
  { view: "board", label: "Board" },
];

/** Switches between list and board; search, period and client stay as they are. */
export function ViewSwitch({ filters, view }: { filters: FilterValues; view: LeadView }) {
  return (
    <SegmentGroup as="nav" label="Ansicht" tourId="view-switch">
      {VIEWS.map((v) => (
        <Link
          key={v.view}
          href={filtersToHref(filters, 1, v.view)}
          aria-current={v.view === view ? "page" : undefined}
          className={segment(v.view === view)}
        >
          <Icon name={v.view} className="size-4" />
          {v.label}
        </Link>
      ))}
    </SegmentGroup>
  );
}
