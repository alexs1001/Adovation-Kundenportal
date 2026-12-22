import type { LeadStatus } from "@/lib/database.types";
import { STATUS_LABELS, STATUS_STYLES } from "@/lib/leads/constants";

export function StatusBadge({ status }: { status: LeadStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs leading-none font-medium ${STATUS_STYLES[status]}`}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {STATUS_LABELS[status]}
    </span>
  );
}
