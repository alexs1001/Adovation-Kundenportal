"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { Icon } from "@/components/icons";
import { useToast } from "@/components/toast";
import type { AttentionLead } from "@/lib/dashboard/attention";
import { telHref } from "@/lib/format";
import { STATUS_LABELS } from "@/lib/leads/constants";
import type { LeadStatus } from "@/lib/database.types";
import { setFollowUp, type ActionState } from "../leads/actions";
import { moveCard } from "../leads/board/actions";

const reasonText = (l: AttentionLead) => {
  switch (l.reason) {
    case "follow_up":
      return "Wiedervorlage heute";
    case "follow_up_late":
      return `Wiedervorlage ${l.since}`;
    case "new":
      return `Neu, ${l.since}`;
    case "overdue":
      return `Wartet seit ${l.since}`;
    case "stale":
      return `Nichts Neues seit ${l.since}`;
    case "no_value":
      return "Auftragswert fehlt noch";
  }
};

/** Leads that wait for the user, each with the one step that is due. */
export function AttentionList({ items }: { items: AttentionLead[] }) {
  const toast = useToast();
  const router = useRouter();
  const [, start] = useTransition();
  const [shown, remove] = useOptimistic(items, (list, id: string) => list.filter((l) => l.id !== id));

  const move = (lead: Pick<AttentionLead, "id" | "title">, from: LeadStatus, to: LeadStatus, undo: boolean) =>
    start(async () => {
      if (!undo) remove(lead.id);
      const result = await moveCard({ leadId: lead.id, from, to, dealValue: "" }).catch((): ActionState => ({
        error: "Keine Verbindung. Der Stand wurde nicht geändert.",
      }));
      if (result.error) {
        toast({ text: result.error, error: true });
        router.refresh();
      } else if (result.notice) toast({ text: result.notice });
      else
        toast({
          text: `${lead.title}: ${STATUS_LABELS[to]}`,
          action: undo ? undefined : { label: "Rückgängig", run: () => move(lead, to, from, true) },
        });
    });

  /** The planned call is done; the status stays as it is. */
  const settle = (lead: AttentionLead) =>
    start(async () => {
      remove(lead.id);
      const form = new FormData();
      form.set("leadId", lead.id);
      const result = await setFollowUp({}, form).catch((): ActionState => ({
        error: "Keine Verbindung. Die Wiedervorlage ist noch offen.",
      }));
      toast({
        text: result.error ?? result.notice ?? `${lead.title}: Wiedervorlage erledigt`,
        error: Boolean(result.error),
      });
      if (result.error) router.refresh();
    });

  return (
    <ul className="divide-line -mx-2 divide-y">
      {shown.map((lead) => {
        const late = lead.reason === "overdue" || lead.reason === "follow_up_late";
        const urgent = late || lead.reason === "new" || lead.reason === "follow_up";
        // For a new lead the call also changes the status, which settles its follow-up.
        const isNew = lead.status === "new";
        return (
          <li
            key={lead.id}
            className="hover:bg-hover relative flex items-center gap-2 px-2 py-3 transition-colors"
          >
            <div className="min-w-0 flex-1">
              <Link
                href={`/leads/${lead.id}`}
                className="block truncate text-[15px] leading-6 font-medium after:absolute after:inset-0"
              >
                {lead.title}
              </Link>
              <p className="text-muted text-[13px] leading-5 @4xl:truncate">
                <span className={late ? "text-bad font-medium" : ""}>{reasonText(lead)}</span>
                {(lead.clientName ?? lead.problem) && (
                  <>
                    <span className="@max-4xl:hidden"> · </span>
                    <span className="@max-4xl:block @max-4xl:truncate">
                      {lead.clientName ?? lead.problem}
                    </span>
                  </>
                )}
              </p>
            </div>
            {urgent ? (
              <button
                type="button"
                onClick={() => (isNew ? move(lead, "new", "contacted", false) : settle(lead))}
                aria-label={`${lead.title} als ${isNew ? "kontaktiert" : "erledigt"} markieren`}
                title={`Als ${isNew ? "kontaktiert" : "erledigt"} markieren`}
                className="text-muted hover:text-ok hover:bg-ok-soft relative z-10 flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium transition active:scale-95 @4xl:px-3"
              >
                <Icon name="check" className="size-[18px]" />
                <span className="hidden @4xl:inline">{isNew ? "Kontaktiert" : "Erledigt"}</span>
              </button>
            ) : null}
            {lead.reason === "no_value" ? (
              <Icon name="chevron" className="text-muted mr-2 size-4" />
            ) : (
              lead.phone && (
                <a
                  href={telHref(lead.phone)}
                  aria-label={`${lead.title} anrufen`}
                  title={lead.phone}
                  className={`relative z-10 flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition active:scale-95 ${
                    urgent
                      ? "bg-accent hover:bg-accent-strong text-white"
                      : "border-line-strong text-muted hover:text-ink bg-surface border"
                  }`}
                >
                  <Icon name="phone" className="size-4" /> Anrufen
                </a>
              )
            )}
          </li>
        );
      })}
    </ul>
  );
}
