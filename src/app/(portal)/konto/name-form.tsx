"use client";

import { useActionState } from "react";
import { FormError, inputClass, secondaryButton } from "@/components/ui";
import { DISPLAY_NAME_MAX } from "@/lib/display-name";
import { setDisplayName, type PasswordState } from "./actions";

export function NameForm({ name }: { name: string | null }) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(setDisplayName, {
    status: "idle",
  });
  return (
    <form action={action} className="max-w-sm space-y-3">
      <label className="block">
        <span className="text-sm font-medium">Vor- und Nachname</span>
        <input
          key={name}
          name="name"
          defaultValue={name ?? ""}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="name"
          className={`mt-1.5 ${inputClass}`}
        />
      </label>
      {state.status === "error" && <FormError>{state.message}</FormError>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={secondaryButton}>
          {pending ? "Wird gespeichert …" : "Namen speichern"}
        </button>
        {state.status === "saved" && !pending && (
          <span role="status" className="text-ok animate-fade text-sm">
            Gespeichert
          </span>
        )}
      </div>
    </form>
  );
}
