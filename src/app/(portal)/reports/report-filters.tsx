import { FilterSelect } from "@/components/filter-select";
import { SegmentGroup } from "@/components/glider";
import { FilterLink } from "@/components/pending";
import { segment } from "@/components/ui";
import { REPORT_PERIODS, type ReportPeriod } from "@/lib/reports/range";

const hrefFor = (period: string, client: string | null) =>
  `/reports?period=${period}${client ? `&client=${client}` : ""}`;

/** Period and (for admins) client; every change applies immediately. */
export function ReportFilters({
  period,
  clientId,
  clients,
}: {
  period: ReportPeriod;
  clientId: string | null;
  /** Empty for client logins, who only see their own figures. */
  clients: { id: string; name: string }[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SegmentGroup label="Zeitraum">
        {REPORT_PERIODS.map((p) => (
          <FilterLink
            key={p.value}
            href={hrefFor(p.value, clientId)}
            aria-current={p.value === period ? "true" : undefined}
            className={segment(p.value === period)}
          >
            {p.label}
          </FilterLink>
        ))}
      </SegmentGroup>
      {clients.length > 0 && (
        <FilterSelect
          label="Kunde"
          value={clientId ?? ""}
          options={[
            { value: "", label: "Alle Kunden", href: hrefFor(period, null) },
            ...clients.map((c) => ({ value: c.id, label: c.name, href: hrefFor(period, c.id) })),
          ]}
          className="w-full sm:w-auto"
        />
      )}
    </div>
  );
}
