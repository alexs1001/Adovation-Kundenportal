"use client";

import { useActionState } from "react";
import { Icon } from "@/components/icons";
import { secondaryButton } from "@/components/ui";
import { setFollowUp, setLeadStatus, type ActionState } from "../leads/actions";

const button = `${secondaryButton} max-sm:flex-1 whitespace-nowrap`;

/** One tap after the call: done, or try again tomorrow. */
export function RowActions({ leadId, isNew, note }: { leadId: string; isNew: boolean; note: string | null }) {
  // For a new lead "done" means contacted, which also settles a due follow-up.
  const [done, doneAction, donePending] = useActionState<ActionState, FormData>(
    isNew ? setLeadStatus : setFollowUp,
    {},
  );
  const [later, laterAction, laterPending] = useActionState<ActionState, FormData>(setFollowUp, {});
  const pending = donePending || laterPending;
  const error = done.error ?? later.error;

  return (
    <div className="flex flex-wrap gap-2 sm:justify-end">
      <form action={doneAction} className="contents">
        <input type="hidden" name="leadId" value={leadId} />
        {isNew && <input type="hidden" name="status" value="contacted" />}
        <button type="submit" disabled={pending} className={button}>
          <Icon name="check" className="size-4" /> {isNew ? "Kontaktiert" : "Erledigt"}
        </button>
      </form>
      <form action={laterAction} className="contents">
        <input type="hidden" name="leadId" value={leadId} />
        <input type="hidden" name="inDays" value="1" />
        <input type="hidden" name="note" value={note ?? ""} />
        <button type="submit" disabled={pending} className={button}>
          Morgen wieder
        </button>
      </form>
      {error && (
        <p className="text-bad w-full text-sm sm:text-right" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
