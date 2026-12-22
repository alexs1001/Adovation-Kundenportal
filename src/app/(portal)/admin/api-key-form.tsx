"use client";

import { useActionState, useState } from "react";
import { inputClass, secondaryButton } from "@/components/ui";
import { createApiKeyAction, type KeyState } from "./actions";

export function ApiKeyForm({ clientId }: { clientId: string }) {
  const [state, action, pending] = useActionState<KeyState, FormData>(createApiKeyAction, {});
  const [copied, setCopied] = useState(false);

  return (
    <div className="space-y-3">
      {state.plainKey && (
        <div className="bg-warn-soft text-warn rounded-2xl p-4 text-sm" role="status">
          <p className="font-medium">Neuer Schlüssel. Er wird nur dieses eine Mal angezeigt.</p>
          <p className="mt-1 leading-6">
            Kopieren Sie ihn jetzt und tragen Sie ihn bei der Landingpage als <code>PORTAL_API_KEY</code> ein
            (in Vercel unter Environment Variables). Bitte nicht per Mail oder Chat verschicken.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="bg-surface block max-w-full overflow-x-auto rounded-lg px-3 py-2 font-mono text-xs">
              {state.plainKey}
            </code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(state.plainKey!);
                setCopied(true);
              }}
              className={secondaryButton}
            >
              {copied ? "Kopiert ✓" : "Kopieren"}
            </button>
          </div>
        </div>
      )}
      <form action={action} className="space-y-2">
        <input type="hidden" name="clientId" value={clientId} />
        <p className="text-sm font-medium">Neue Landingpage verbinden</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            name="label"
            placeholder="Name der Landingpage, z. B. Landingpage Keller"
            aria-label="Name der Landingpage"
            maxLength={80}
            className={`sm:flex-1 ${inputClass}`}
          />
          <button type="submit" disabled={pending} className={secondaryButton}>
            Schlüssel erzeugen
          </button>
        </div>
      </form>
      {state.error && <p className="text-bad text-sm">{state.error}</p>}
    </div>
  );
}
