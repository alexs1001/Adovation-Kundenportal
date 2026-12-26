"use client";

import { useTransition } from "react";
import { useToast } from "@/components/toast";
import { secondaryButton } from "@/components/ui";
import { confirmMessageAction } from "./actions";

export function ConfirmButton({ messageId }: { messageId: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const { ok } = await confirmMessageAction(messageId).catch(() => ({ ok: false }));
          if (!ok) toast({ text: "Das hat nicht geklappt. Bitte erneut versuchen.", error: true });
        })
      }
      className={secondaryButton}
    >
      Verstanden
    </button>
  );
}
