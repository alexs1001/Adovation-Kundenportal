"use client";

import { useActionState } from "react";
import { secondaryButton } from "@/components/ui";
import { sendTestMailAction, type FormState } from "./actions";

export function TestMailForm({ email }: { email: string | null }) {
  const [state, action, pending] = useActionState<FormState>(sendTestMailAction, {});
  return (
    <form action={action} className="space-y-2">
      <button type="submit" disabled={pending || !email} className={secondaryButton}>
        {pending ? "Wird gesendet …" : "Testmail an mich senden"}
      </button>
      {email && <p className="text-muted text-xs">Geht an {email}.</p>}
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.ok && (
        <p className="text-sm text-emerald-700">Testmail verschickt. Bitte auch im Spam-Ordner nachsehen.</p>
      )}
    </form>
  );
}
