"use client";

import { useActionState, useState } from "react";
import { createApiKeyAction, type KeyState } from "./actions";

export function ApiKeyForm({ clientId }: { clientId: string }) {
  const [state, action, pending] = useActionState<KeyState, FormData>(createApiKeyAction, {});
  const [copied, setCopied] = useState(false);

  return (
    <div className="space-y-3">
      {state.plainKey && (
        <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-950" role="status">
          <p className="font-medium">Neuer Schlüssel. Er wird nur dieses eine Mal angezeigt.</p>
          <p className="mt-1">
            Jetzt in die Umgebungsvariablen der Landingpage eintragen (<code>PORTAL_API_KEY</code>), nicht per
            Mail oder Chat verschicken.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="block max-w-full overflow-x-auto rounded-lg bg-white px-3 py-2 font-mono text-xs">
              {state.plainKey}
            </code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(state.plainKey!);
                setCopied(true);
              }}
              className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-white"
            >
              {copied ? "Kopiert" : "Kopieren"}
            </button>
          </div>
        </div>
      )}
      <form action={action} className="flex flex-wrap gap-2">
        <input type="hidden" name="clientId" value={clientId} />
        <input
          name="label"
          placeholder="Bezeichnung, z. B. Landingpage Keller"
          maxLength={80}
          className="focus:border-accent focus:ring-accent/20 min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:ring-4"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          Schlüssel erzeugen
        </button>
      </form>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
    </div>
  );
}
