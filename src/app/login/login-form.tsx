"use client";

import { useActionState, useState } from "react";
import { PasswordInput } from "@/components/password-input";
import { PublicShell, publicTitle } from "@/components/public-shell";
import { FormError, inputClass, Notice, primaryButton, secondaryButton, textLink } from "@/components/ui";
import { requestMagicLink, signInWithPassword, type LoginState } from "./actions";
import { LoginGuide } from "./login-guide";

export type LoginMode = "link" | "password";

const IDLE: LoginState = { status: "idle" };

/**
 * Login by e-mail link is the default, because it needs nothing but access to the mailbox.
 * Users who already set a password can switch to the password form.
 */
export function LoginForm({
  next,
  notice,
}: {
  /** Page to open afterwards, already checked. */
  next: string;
  /** Why the user is here, e.g. an expired link. */
  notice?: string;
}) {
  const [mode, setMode] = useState<LoginMode>("link");
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);

  const [link, requestLink, linkPending] = useActionState<LoginState, FormData>(async (prev, form) => {
    const result = await requestMagicLink(prev, form);
    if (result.status === "sent") setSentTo(result.email ?? "");
    return result;
  }, IDLE);
  const [password, signIn, passwordPending] = useActionState<LoginState, FormData>(signInWithPassword, IDLE);

  const byLink = mode === "link";
  const state = byLink ? link : password;
  const pending = byLink ? linkPending : passwordPending;
  const wide = "min-h-11 w-full";

  if (sentTo !== null) {
    return (
      <PublicShell aside={<LoginGuide mode="link" sent />}>
        <h1 className={publicTitle}>Fast geschafft</h1>
        <div className="mt-5">
          <Notice tone="ok" role="status">
            <p className="font-medium">Bitte prüfen Sie Ihr Postfach.</p>
            <p className="mt-1">
              Wenn für {sentTo} ein Zugang besteht, haben wir Ihnen gerade einen Anmeldelink geschickt. Er ist
              60 Minuten gültig.
            </p>
          </Notice>
        </div>
        <button
          type="button"
          onClick={() => setSentTo(null)}
          className={`${textLink} mt-6 text-left text-sm`}
        >
          Keine E-Mail bekommen? Neuen Link anfordern
        </button>
      </PublicShell>
    );
  }

  return (
    <PublicShell aside={<LoginGuide mode={mode} sent={false} />}>
      <h1 className={publicTitle}>Anmelden</h1>
      <p className="text-muted mt-1.5 text-sm leading-6">
        {byLink
          ? "Wir schicken Ihnen einen Link, mit dem Sie sich ohne Passwort anmelden."
          : "Mit Ihrer E-Mail-Adresse und Ihrem Passwort."}
      </p>
      {notice && (
        <div className="mt-5">
          <Notice tone="warn" role="alert">
            {notice}
          </Notice>
        </div>
      )}

      <form action={byLink ? requestLink : signIn} className="mt-6 space-y-4">
        <input type="hidden" name="next" value={next} />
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
            className={`${inputClass} mt-1.5 min-h-11`}
          />
        </label>
        {!byLink && (
          <div className="animate-rise">
            <PasswordInput
              name="password"
              label="Passwort"
              autoComplete="current-password"
              className={`${inputClass} min-h-11`}
            />
          </div>
        )}
        {state.status === "error" && <FormError>{state.message}</FormError>}
        <button type="submit" disabled={pending} className={`${primaryButton} ${wide}`}>
          {byLink
            ? pending
              ? "Wird gesendet …"
              : "Anmeldelink senden"
            : pending
              ? "Anmeldung läuft …"
              : "Anmelden"}
        </button>
      </form>

      <div className="border-line mt-6 border-t pt-5">
        <p className="text-sm font-medium">
          {byLink ? "Schon einmal angemeldet?" : "Noch kein Passwort oder vergessen?"}
        </p>
        <p className="text-muted mt-0.5 text-[13px] leading-5">
          {byLink
            ? "Wenn Sie bereits ein Passwort festgelegt haben, geht es damit schneller."
            : "Kein Problem, melden Sie sich per E-Mail-Link an."}
        </p>
        <button
          type="button"
          onClick={() => setMode(byLink ? "password" : "link")}
          className={`${secondaryButton} ${wide} mt-3.5`}
        >
          {byLink ? "Mit Passwort anmelden" : "Anmeldelink per E-Mail"}
        </button>
      </div>
    </PublicShell>
  );
}
