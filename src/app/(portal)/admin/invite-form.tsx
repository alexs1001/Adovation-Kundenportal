"use client";

import { useActionState } from "react";
import { inputClass, primaryButton } from "@/components/ui";
import { inviteUserAction, type FormState } from "./actions";

export function InviteForm({ clientId, role }: { clientId: string | null; role: "client" | "admin" }) {
  const [state, action, pending] = useActionState<FormState, FormData>(inviteUserAction, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="role" value={role} />
      {clientId && <input type="hidden" name="clientId" value={clientId} />}
      <p className="text-sm font-medium">Person einladen</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          name="email"
          type="email"
          required
          placeholder="E-Mail-Adresse"
          aria-label="E-Mail-Adresse"
          className={`sm:flex-1 ${inputClass}`}
        />
        <input
          name="full_name"
          placeholder="Name (optional)"
          aria-label="Name (optional)"
          className={`sm:flex-1 ${inputClass}`}
        />
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Wird gesendet …" : "Einladen"}
        </button>
      </div>
      <p className="text-muted text-xs">
        Die Person bekommt eine E-Mail mit einem Anmeldelink. Ein Passwort braucht sie nicht.
      </p>
      {state.fieldErrors?.email && <p className="text-sm text-red-600">{state.fieldErrors.email}</p>}
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700">Einladung verschickt.</p>}
    </form>
  );
}
