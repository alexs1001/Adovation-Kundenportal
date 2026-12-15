import type { LeadStatus } from "@/lib/database.types";
import { STATUS_LABELS, STATUS_STYLES } from "@/lib/leads/constants";

export function StatusBadge({ status }: { status: LeadStatus }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}
