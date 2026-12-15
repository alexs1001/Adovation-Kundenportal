"use server";

import { redirect } from "next/navigation";
import { applyLinkToken } from "@/lib/leads/link-action";

export async function confirmLinkAction(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  await applyLinkToken(token);
  // The page shows the outcome from the lead's current status.
  redirect(`/l/${encodeURIComponent(token)}`);
}
