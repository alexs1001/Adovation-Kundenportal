"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { controlClass, segment, segmentGroup } from "@/components/ui";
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
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3" aria-busy={pending}>
      <div className={segmentGroup} aria-label="Zeitraum">
        {REPORT_PERIODS.map((p) => (
          <Link
            key={p.value}
            href={hrefFor(p.value, clientId)}
            scroll={false}
            aria-current={p.value === period ? "true" : undefined}
            className={segment(p.value === period)}
          >
            {p.label}
          </Link>
        ))}
      </div>
      {clients.length > 0 && (
        <select
          value={clientId ?? ""}
          onChange={(e) => {
            const next = e.target.value || null;
            startTransition(() => router.replace(hrefFor(period, next), { scroll: false }));
          }}
          aria-label="Kunde"
          className={`${controlClass} w-full sm:w-auto`}
        >
          <option value="">Alle Kunden</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
