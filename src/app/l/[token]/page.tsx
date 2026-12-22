import { pageTitle } from "@/lib/brand";
import Link from "next/link";
import { connection } from "next/server";
import { PublicShell } from "@/components/public-shell";
import { primaryButton } from "@/components/ui";
import { STATUS_LABELS } from "@/lib/leads/constants";
import { inspectLinkToken } from "@/lib/leads/link-action";
import { ACTION_LINKS } from "@/lib/mail/action-links";
import { confirmLinkAction } from "./actions";

export const metadata = { title: pageTitle("Lead-Status") };
export const instant = false;

/**
 * Landing page for the status links in lead e-mails. Opening the link changes
 * nothing: mail scanners open links automatically, so the change needs a tap
 * on the button (POST).
 */
export default async function LinkActionPage({ params }: PageProps<"/l/[token]">) {
  await connection();
  const { token } = await params;
  const state = await inspectLinkToken(token);
  const label = (s: string) => ACTION_LINKS.find((a) => a.status === s)?.label ?? s;

  return (
    <PublicShell>
      {state.kind === "invalid" && (
        <>
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.025em]">
            Link nicht mehr gültig
          </h1>
          <p className="text-muted mt-2 text-sm leading-6">
            Dieser Link ist abgelaufen oder unvollständig. Bitte öffnen Sie den Lead im Portal.
          </p>
        </>
      )}

      {state.kind === "ready" && (
        <>
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.025em]">{state.leadName}</h1>
          {state.clientName && <p className="text-muted mt-1 text-sm">{state.clientName}</p>}
          <p className="mt-6 text-base leading-7">
            Status auf <strong>„{label(state.payload.status)}“</strong> setzen?
          </p>
          <form action={confirmLinkAction} className="mt-6">
            <input type="hidden" name="token" value={token} />
            <button type="submit" className={`${primaryButton} w-full py-3 text-base`}>
              Ja, „{label(state.payload.status)}“
            </button>
          </form>
        </>
      )}

      {state.kind === "done" && (
        <>
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.025em]">Gespeichert</h1>
          <p className="text-muted mt-2 text-sm leading-6">
            {state.leadName} steht jetzt auf „{STATUS_LABELS[state.current]}“. Danke!
          </p>
        </>
      )}

      {state.kind === "stale" && (
        <>
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.025em]">Schon bearbeitet</h1>
          <p className="text-muted mt-2 text-sm leading-6">
            {state.leadName} steht inzwischen auf „{STATUS_LABELS[state.current]}“. Dieser Link ändert nichts
            mehr. Weitere Änderungen bitte im Portal.
          </p>
        </>
      )}

      {state.kind !== "invalid" ? (
        <Link
          href={`/leads/${state.payload.leadId}`}
          className="text-accent-text mt-8 inline-block text-sm font-medium hover:underline"
        >
          Lead im Portal öffnen →
        </Link>
      ) : (
        <Link
          href="/leads"
          className="text-accent-text mt-8 inline-block text-sm font-medium hover:underline"
        >
          Zum Portal →
        </Link>
      )}
    </PublicShell>
  );
}
