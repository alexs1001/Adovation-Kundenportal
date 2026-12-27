"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { NEXT_COOKIE, safeNextPath } from "@/lib/next-path";
import { allowRequest, requestIp } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export interface LoginState {
  status: "idle" | "sent" | "error";
  message?: string;
  email?: string;
}

const emailSchema = z.email().max(254);

const TOO_MANY_ATTEMPTS =
  "Zu viele Anmeldeversuche. Bitte warten Sie einige Minuten und versuchen Sie es dann erneut.";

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
    return { status: "error", message: TOO_MANY_ATTEMPTS, email };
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

  // The link only opens the page asked for if it is opened in this browser; else the start page.
  const next = safeNextPath(formData.get("next"));
  const jar = await cookies();
  if (next === "/") jar.delete({ name: NEXT_COOKIE, path: "/auth" });
  else {
    jar.set(NEXT_COOKIE, next, {
      path: "/auth",
      maxAge: 60 * 60,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }
  return { status: "sent", email };
}

export async function signInWithPassword(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const rawEmail = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const parsed = emailSchema.safeParse(rawEmail);
  if (!parsed.success) {
    return { status: "error", message: "Bitte geben Sie eine gültige E-Mail-Adresse ein.", email: rawEmail };
  }
  const email = parsed.data;
  if (!password || password.length > 200) {
    return { status: "error", message: "Bitte geben Sie Ihr Passwort ein.", email };
  }

  // Separate buckets from the magic link, a little looser because typos are common.
  const ip = await requestIp();
  const [ipOk, emailOk] = await Promise.all([
    allowRequest("password-ip", ip, 20, 15 * 60),
    allowRequest("password-email", email, 8, 15 * 60),
  ]);
  if (!ipOk || !emailOk) {
    return { status: "error", message: TOO_MANY_ATTEMPTS, email };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.status === 429) {
      return { status: "error", message: TOO_MANY_ATTEMPTS, email };
    }
    if (error.status && error.status >= 500) {
      console.error(
        JSON.stringify({ event: "password_login_failed", code: error.code ?? null, status: error.status }),
      );
      return {
        status: "error",
        message: "Die Anmeldung hat gerade nicht geklappt. Bitte später erneut versuchen.",
        email,
      };
    }
    // Same answer for unknown addresses, wrong passwords and accounts without a password.
    return {
      status: "error",
      message:
        "E-Mail-Adresse oder Passwort stimmen nicht. Noch kein Passwort oder vergessen? Melden Sie sich mit einem Link an.",
      email,
    };
  }

  redirect(safeNextPath(formData.get("next")));
}
