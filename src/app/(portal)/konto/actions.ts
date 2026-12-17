"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { PASSWORD_PROMPT_SKIPPED_FLAG, PASSWORD_SET_FLAG, passwordProblem } from "@/lib/password";
import { createClient } from "@/lib/supabase/server";

export interface PasswordState {
  status: "idle" | "saved" | "error";
  message?: string;
}

export async function setPassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const session = await requireSession();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const welcome = formData.get("welcome") === "1";

  const problem = passwordProblem(password, session.email);
  if (problem) return { status: "error", message: problem };
  if (password !== confirm) {
    return { status: "error", message: "Die beiden Passwörter stimmen nicht überein." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password,
    data: { [PASSWORD_SET_FLAG]: true },
  });
  if (error) {
    if (error.code === "same_password") {
      // Nothing to change, but make sure the flag is set.
      await supabase.auth.updateUser({ data: { [PASSWORD_SET_FLAG]: true } });
      return { status: "error", message: "Das ist bereits Ihr aktuelles Passwort." };
    }
    if (error.code === "weak_password") {
      return { status: "error", message: "Dieses Passwort ist zu schwach. Bitte wählen Sie ein längeres." };
    }
    if (error.code === "reauthentication_needed" || error.status === 401) {
      return {
        status: "error",
        message:
          "Aus Sicherheitsgründen melden Sie sich bitte einmal ab und mit einem Anmeldelink neu an. Danach können Sie das Passwort ändern.",
      };
    }
    console.error(
      JSON.stringify({ event: "password_update_failed", code: error.code ?? null, status: error.status }),
    );
    return {
      status: "error",
      message: "Das Passwort konnte nicht gespeichert werden. Bitte später erneut versuchen.",
    };
  }

  if (welcome) redirect("/");
  refresh(); // footer link and card title switch to "Passwort ändern"
  return { status: "saved" };
}

/** "Später" on the first-login prompt: do not ask again; the password can be set under "Mein Zugang". */
export async function skipPasswordPrompt() {
  await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ data: { [PASSWORD_PROMPT_SKIPPED_FLAG]: true } });
  if (error) {
    console.error(JSON.stringify({ event: "password_prompt_skip_failed", code: error.code ?? null }));
  }
  redirect("/");
}
