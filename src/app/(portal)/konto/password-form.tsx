"use client";

import { useActionState } from "react";
import { PasswordInput } from "@/components/password-input";
import { inputClass, primaryButton } from "@/components/ui";
import { PASSWORD_MIN_LENGTH } from "@/lib/password";
import { setPassword, type PasswordState } from "./actions";

export function PasswordForm({
  email,
  welcome,
  hasPassword,
}: {
  email: string | null;
  welcome: boolean;
  hasPassword: boolean;
}) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(setPassword, { status: "idle" });

  return (
    <form action={action} className="max-w-sm space-y-4">
      {/* Lets password managers save the password together with the e-mail address. */}
      <input type="email" name="username" value={email ?? ""} autoComplete="username" readOnly hidden />
      {welcome && <input type="hidden" name="welcome" value="1" />}
      <PasswordInput
        name="password"
        label={hasPassword ? "Neues Passwort" : "Passwort"}
        autoComplete="new-password"
        className={inputClass}
        hint={`Mindestens ${PASSWORD_MIN_LENGTH} Zeichen. Gut merkbar sind mehrere Wörter, z. B. „Keller blau Sonne 7“.`}
      />
      <PasswordInput
        name="confirm"
        label="Passwort wiederholen"
        autoComplete="new-password"
        className={inputClass}
      />
      {state.status === "error" && (
        <p className="text-sm text-red-600" role="alert">
          {state.message}
        </p>
      )}
      {state.status === "saved" && (
        <p className="text-sm text-green-700" role="status">
          Passwort gespeichert. Sie können sich jetzt auf jedem Gerät mit E-Mail-Adresse und Passwort
          anmelden.
        </p>
      )}
      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? "Wird gespeichert …" : "Passwort speichern"}
      </button>
    </form>
  );
}
