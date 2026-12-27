"use client";

import { useState, useTransition } from "react";
import { removeDevice } from "./actions";

export function RemoveDeviceButton({ id, name }: { id: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Push auf ${name} ausschalten`}
      onClick={() => startTransition(async () => setFailed(!(await removeDevice(id)).ok))}
      className={`${failed ? "text-bad" : "text-muted hover:text-ink"} text-sm font-medium hover:underline disabled:opacity-60`}
    >
      {failed ? "Nicht geklappt, erneut versuchen" : "Ausschalten"}
    </button>
  );
}
