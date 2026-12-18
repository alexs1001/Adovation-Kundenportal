"use client";

import { useActionState, useState } from "react";
import { PasswordInput } from "@/components/password-input";
import { requestMagicLink, signInWithPassword, type LoginState } from "./actions";
import { LoginGuide } from "./login-guide";

const inputClass =
  "focus:border-accent focus:ring-accent/20 block w-full rounded-xl border border-zinc-200 px-4 py-3 text-base outline-none focus:ring-4";
const submitClass =
  "w-full rounded-xl bg-zinc-900 px-4 py-3 text-base font-medium text-white transition hover:bg-zinc-700 disabled:opacity-60";
const switchClass =
  "w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-base font-medium transition hover:bg-zinc-50";
const textLinkClass = "text-accent text-sm font-medium hover:underline";

export type LoginMode = "link" | "password";

/**
 * Login by e-mail link is the default, because it needs nothing but access to the mailbox.
 * Users who already set a password can switch to the password form.
 */
export function LoginForm() {
  const [mode, setMode] = useState<LoginMode>("link");
  const [email, setEmail] = useState("");
  // Changing the key remounts the link form, which resets its "sent" state.
  const [linkFormKey, setLinkFormKey] = useState(0);

  return (
    <>
      {mode === "link" ? (
        <LinkForm
          key={linkFormKey}
          email={email}
          setEmail={setEmail}
          onUsePassword={() => setMode("password")}
          onRestart={() => setLinkFormKey((k) => k + 1)}
        />
      ) : (
        <PasswordForm email={email} setEmail={setEmail} onUseLink={() => setMode("link")} />
      )}
    </>
  );
}

function EmailField({ email, setEmail }: { email: string; setEmail: (value: string) => void }) {
  return (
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
}

function ErrorMessage({ state }: { state: LoginState }) {
  if (state.status !== "error") return null;
  return (
    <p className="text-sm text-red-600" role="alert">
      {state.message}
    </p>
  );
}

function LinkForm({
  email,
  setEmail,
  onUsePassword,
  onRestart,
}: {
  email: string;
  setEmail: (value: string) => void;
  onUsePassword: () => void;
  onRestart: () => void;
}) {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestMagicLink, {
    status: "idle",
  });

  if (state.status === "sent") {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl bg-emerald-50 p-5 text-emerald-950" role="status">
          <p className="font-medium">Bitte prüfen Sie Ihr Postfach.</p>
          <p className="mt-2 text-sm leading-6">
            Wenn für {state.email} ein Zugang besteht, haben wir Ihnen gerade einen Anmeldelink geschickt. Er
            ist 60 Minuten gültig.
          </p>
        </div>
        <LoginGuide mode="link" sent />
        <p className="text-center">
          <button type="button" onClick={onRestart} className={textLinkClass}>
            Keine E-Mail bekommen? Neuen Link anfordern
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form action={action} className="space-y-4">
        <p className="text-muted text-sm leading-6">
          Geben Sie Ihre E-Mail-Adresse ein. Wir schicken Ihnen einen Link, mit dem Sie sich ohne Passwort
          anmelden.
        </p>
        <EmailField email={email} setEmail={setEmail} />
        <ErrorMessage state={state} />
        <button type="submit" disabled={pending} className={submitClass}>
          {pending ? "Wird gesendet …" : "Anmeldelink senden"}
        </button>
      </form>

      <div className="border-t border-zinc-200 pt-6 text-center">
        <p className="text-sm font-medium">Schon einmal angemeldet?</p>
        <p className="text-muted mt-1 text-sm leading-6">
          Wenn Sie bereits ein Passwort festgelegt haben, geht es damit schneller.
        </p>
        <button type="button" onClick={onUsePassword} className={`${switchClass} mt-3`}>
          Mit Passwort anmelden
        </button>
      </div>

      <LoginGuide mode="link" sent={false} />
    </div>
  );
}

function PasswordForm({
  email,
  setEmail,
  onUseLink,
}: {
  email: string;
  setEmail: (value: string) => void;
  onUseLink: () => void;
}) {
  const [state, action, pending] = useActionState<LoginState, FormData>(signInWithPassword, {
    status: "idle",
  });

  return (
    <div className="space-y-6">
      <form action={action} className="space-y-4">
        <EmailField email={email} setEmail={setEmail} />
        <PasswordInput
          name="password"
          label="Passwort"
          autoComplete="current-password"
          className={inputClass}
        />
        <ErrorMessage state={state} />
        <button type="submit" disabled={pending} className={submitClass}>
          {pending ? "Anmeldung läuft …" : "Anmelden"}
        </button>
      </form>

      <div className="border-t border-zinc-200 pt-6 text-center">
        <p className="text-sm font-medium">Noch kein Passwort oder vergessen?</p>
        <p className="text-muted mt-1 text-sm leading-6">Kein Problem, melden Sie sich per E-Mail-Link an.</p>
        <button type="button" onClick={onUseLink} className={`${switchClass} mt-3`}>
          Anmeldelink per E-Mail
        </button>
      </div>

      <LoginGuide mode="password" sent={false} />
    </div>
  );
}
