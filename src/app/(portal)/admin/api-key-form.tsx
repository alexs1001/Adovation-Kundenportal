"use client";

import { useActionState } from "react";
import { CopyButton } from "@/components/copy-button";
import { FormError, primaryButton, secondaryButton } from "@/components/ui";
import { createApiKeyAction, type KeyState } from "./campaign-actions";

export function ApiKeyForm({ siteId, first }: { siteId: string; first: boolean }) {
  const [state, action, pending] = useActionState<KeyState, FormData>(createApiKeyAction, {});

  return (
    <div className="space-y-3">
      {state.plainKey && (
        <div className="bg-warn-soft text-warn rounded-xl p-4 text-sm" role="status">
          <p className="font-medium">Neuer Schlüssel. Er wird nur dieses eine Mal angezeigt.</p>
          <p className="mt-1 leading-6">
            Tragen Sie ihn jetzt in Vercel beim Projekt der Seite unter „Environment Variables“ mit dem Namen{" "}
            <code>PORTAL_API_KEY</code> ein und veröffentlichen Sie die Seite neu. Bitte nicht per Mail oder
            Chat verschicken, auch nicht an Claude.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="bg-surface block max-w-full overflow-x-auto rounded-lg px-3 py-2 font-mono text-xs">
              {state.plainKey}
            </code>
            <CopyButton text={state.plainKey} />
          </div>
        </div>
      )}
      <form action={action}>
        <input type="hidden" name="siteId" value={siteId} />
        <button type="submit" disabled={pending} className={first ? primaryButton : secondaryButton}>
          {first ? "Schlüssel erzeugen" : "Neuen Schlüssel erzeugen"}
        </button>
      </form>
      {state.error && <FormError>{state.error}</FormError>}
    </div>
  );
}
