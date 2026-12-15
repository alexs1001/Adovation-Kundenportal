"use client";

import { useActionState } from "react";
import { requestMagicLink, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestMagicLink, { status: "idle" });

  if (state.status === "sent") {
    return (
      <div className="rounded-2xl bg-zinc-50 p-5" role="status">
        <p className="font-medium">Bitte prüfen Sie Ihr Postfach.</p>
        <p className="text-muted mt-2 text-sm leading-6">
          Wenn für {state.email} ein Zugang besteht, haben wir Ihnen einen Anmeldelink geschickt. Er ist 60
          Minuten gültig.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="text-sm font-medium">E-Mail-Adresse</span>
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder="name@firma.de"
          className="focus:border-accent focus:ring-accent/20 mt-1.5 block w-full rounded-xl border border-zinc-200 px-4 py-3 text-base outline-none focus:ring-4"
        />
      </label>
      {state.status === "error" && (
        <p className="text-sm text-red-600" role="alert">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-zinc-900 px-4 py-3 text-base font-medium text-white transition hover:bg-zinc-700 disabled:opacity-60"
      >
        {pending ? "Wird gesendet …" : "Anmeldelink senden"}
      </button>
    </form>
  );
}
