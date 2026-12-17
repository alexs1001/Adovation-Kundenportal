"use client";

import { useActionState, useState } from "react";
import { PasswordInput } from "@/components/password-input";
import { requestMagicLink, signInWithPassword, type LoginState } from "./actions";

const inputClass =
  "focus:border-accent focus:ring-accent/20 block w-full rounded-xl border border-zinc-200 px-4 py-3 text-base outline-none focus:ring-4";
const submitClass =
  "w-full rounded-xl bg-zinc-900 px-4 py-3 text-base font-medium text-white transition hover:bg-zinc-700 disabled:opacity-60";
const switchClass = "text-accent text-sm font-medium hover:underline";

type Mode = "password" | "link";

export function LoginForm() {
  const [mode, setMode] = useState<Mode>("password");
  const [email, setEmail] = useState("");
  const [pwState, pwAction, pwPending] = useActionState<LoginState, FormData>(signInWithPassword, {
    status: "idle",
  });
  const [linkState, linkAction, linkPending] = useActionState<LoginState, FormData>(requestMagicLink, {
    status: "idle",
  });

  if (mode === "link" && linkState.status === "sent") {
    return (
      <div className="rounded-2xl bg-zinc-50 p-5" role="status">
        <p className="font-medium">Bitte prüfen Sie Ihr Postfach.</p>
        <p className="text-muted mt-2 text-sm leading-6">
          Wenn für {linkState.email} ein Zugang besteht, haben wir Ihnen einen Anmeldelink geschickt. Er ist
          60 Minuten gültig.
        </p>
      </div>
    );
  }

  const state = mode === "password" ? pwState : linkState;
  const emailField = (
    <label className="block">
      <span className="text-sm font-medium">E-Mail-Adresse</span>
      <input
        type="email"
        name="email"
        required
        autoComplete="username"
        inputMode="email"
        placeholder="name@firma.de"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className={`${inputClass} mt-1.5`}
      />
    </label>
  );
  const error = state.status === "error" && (
    <p className="text-sm text-red-600" role="alert">
      {state.message}
    </p>
  );

  if (mode === "link") {
    return (
      <form action={linkAction} className="space-y-4">
        <p className="text-muted text-sm leading-6">
          Kein Passwort oder Passwort vergessen? Wir schicken Ihnen einen Link, mit dem Sie sich ohne Passwort
          anmelden.
        </p>
        {emailField}
        {error}
        <button type="submit" disabled={linkPending} className={submitClass}>
          {linkPending ? "Wird gesendet …" : "Anmeldelink senden"}
        </button>
        <p className="text-center">
          <button type="button" onClick={() => setMode("password")} className={switchClass}>
            Mit Passwort anmelden
          </button>
        </p>
      </form>
    );
  }

  return (
    <form action={pwAction} className="space-y-4">
      {emailField}
      <PasswordInput
        name="password"
        label="Passwort"
        autoComplete="current-password"
        className={inputClass}
      />
      {error}
      <button type="submit" disabled={pwPending} className={submitClass}>
        {pwPending ? "Anmeldung läuft …" : "Anmelden"}
      </button>
      <p className="text-center">
        <button type="button" onClick={() => setMode("link")} className={switchClass}>
          Passwort vergessen? Anmeldelink per E-Mail
        </button>
      </p>
    </form>
  );
}
