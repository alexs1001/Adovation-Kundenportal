"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** "Verstanden": the message no longer opens by itself, on none of the user's devices. */
export async function confirmMessageAction(messageId: string): Promise<{ ok: boolean }> {
  const session = await requireSession();
  const id = z.uuid().safeParse(messageId);
  if (!id.success) return { ok: false };
  const supabase = await createClient();
  // RLS: only for messages the user may see, and only in the own name.
  const { error } = await supabase
    .from("message_reads")
    .insert({ message_id: id.data, user_id: session.userId });
  // Already confirmed on another device.
  if (error && error.code !== "23505") {
    console.error(JSON.stringify({ event: "message_confirm_failed", code: error.code ?? null }));
    return { ok: false };
  }
  revalidatePath("/dashboard");
  revalidatePath("/messages");
  return { ok: true };
}
