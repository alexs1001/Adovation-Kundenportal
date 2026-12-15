"use server";

import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { allowRequest, requestIp } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export interface LoginState {
  status: "idle" | "sent" | "error";
  message?: string;
  email?: string;
}

const emailSchema = z.email().max(254);

export async function requestMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = emailSchema.safeParse(
    String(formData.get("email") ?? "")
      .trim()
      .toLowerCase(),
  );
  if (!parsed.success) {
    return { status: "error", message: "Bitte geben Sie eine gültige E-Mail-Adresse ein." };
  }
  const email = parsed.data;

  const ip = await requestIp();
  const [ipOk, emailOk] = await Promise.all([
    allowRequest("login-ip", ip, 10, 15 * 60),
    allowRequest("login-email", email, 5, 15 * 60),
  ]);
  if (!ipOk || !emailOk) {
    return {
      status: "error",
      message: "Zu viele Anmeldeversuche. Bitte warten Sie einige Minuten und versuchen Sie es dann erneut.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: `${publicEnv().NEXT_PUBLIC_APP_URL}/auth/confirm`,
    },
  });

  // Unknown addresses get the same answer, so the form does not reveal who has an account.
  if (error && error.status !== 400 && error.status !== 422 && error.code !== "otp_disabled") {
    console.error(
      JSON.stringify({ event: "magic_link_failed", code: error.code ?? null, status: error.status }),
    );
    if (error.status === 429) {
      return { status: "error", message: "Bitte warten Sie kurz, bevor Sie einen neuen Link anfordern." };
    }
    return {
      status: "error",
      message: "Der Anmeldelink konnte nicht gesendet werden. Bitte später erneut versuchen.",
    };
  }

  return { status: "sent", email };
}
