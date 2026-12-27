"use client";

import { useActionState } from "react";
import { useToast } from "@/components/toast";
import type { ActionState } from "./actions";

/** Form action for a lead that confirms in a toast; errors stay in the state, next to the form. */
export function useLeadAction(
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>,
  success: string,
) {
  const toast = useToast();
  return useActionState<ActionState, FormData>(async (prev, formData) => {
    const result = await action(prev, formData).catch((): ActionState => ({
      error: "Keine Verbindung. Bitte versuchen Sie es noch einmal.",
    }));
    if (!result.error) toast({ text: result.notice ?? success });
    return result;
  }, {});
}
