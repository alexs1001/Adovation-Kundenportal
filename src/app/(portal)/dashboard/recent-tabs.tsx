"use client";

import { useState, type ReactNode } from "react";
import { SegmentGroup } from "@/components/glider";
import { segment, surface } from "@/components/ui";

const VIEWS = [
  { key: "leads", label: "Neueste Leads" },
  { key: "activity", label: "Letzte Aktivität" },
] as const;

/** Newest leads and the history share one card, so only one list is shown at a time. */
export function RecentTabs(content: Record<(typeof VIEWS)[number]["key"], ReactNode>) {
  const [view, setView] = useState<(typeof VIEWS)[number]["key"]>("leads");
  return (
    <section aria-label="Zuletzt passiert" data-intro="paint" className={`${surface} p-5 sm:p-6`}>
      <SegmentGroup label="Zuletzt passiert">
        {VIEWS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === view}
            onClick={() => setView(key)}
            className={segment(key === view)}
          >
            {label}
          </button>
        ))}
      </SegmentGroup>
      {VIEWS.map(({ key }) => (
        <div key={key} hidden={key !== view} className="pt-3">
          {content[key]}
        </div>
      ))}
    </section>
  );
}
