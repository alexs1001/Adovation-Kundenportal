"use client";

import { useActionState } from "react";
import { inviteUserAction, type FormState } from "./actions";

export function InviteForm({ clientId, role }: { clientId: string | null; role: "client" | "admin" }) {
  const [state, action, pending] = useActionState<FormState, FormData>(inviteUserAction, {});
  const input =
    "min-w-0 rounded-xl border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-accent focus:ring-4 focus:ring-accent/20";
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="role" value={role} />
      {clientId && <input type="hidden" name="clientId" value={clientId} />}
      <div className="flex flex-wrap gap-2">
        <input
          name="email"
          type="email"
          required
          placeholder="E-Mail-Adresse"
          className={`flex-1 ${input}`}
        />
        <input name="full_name" placeholder="Name (optional)" className={`flex-1 ${input}`} />
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          Einladen
        </button>
      </div>
      {state.fieldErrors?.email && <p className="text-sm text-red-600">{state.fieldErrors.email}</p>}
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700">Einladung verschickt.</p>}
    </form>
  );
}
