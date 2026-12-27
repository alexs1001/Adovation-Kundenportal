"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { DEMO_NOTICE } from "@/lib/demo/mode";
import { DISPLAY_NAME_KEY, DISPLAY_NAME_MAX } from "@/lib/display-name";
import { PASSWORD_PROMPT_SKIPPED_FLAG, PASSWORD_SET_FLAG, passwordProblem } from "@/lib/password";
import { createClient } from "@/lib/supabase/server";

export interface PasswordState {
  status: "idle" | "saved" | "error";
  message?: string;
}

export async function setPassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const session = await requireSession();
  if (session.demo) return { status: "error", message: DEMO_NOTICE };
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
  refresh(); // the card title switches to "Passwort ändern"
  return { status: "saved" };
}

/** Name for the greeting and the menu. Only steers the interface, see lib/display-name.ts. */
export async function setDisplayName(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const session = await requireSession();
  if (session.demo) return { status: "error", message: DEMO_NOTICE };
  const name = String(formData.get("name") ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (name.length > DISPLAY_NAME_MAX) {
    return { status: "error", message: `Höchstens ${DISPLAY_NAME_MAX} Zeichen, bitte kürzen.` };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ data: { [DISPLAY_NAME_KEY]: name || null } });
  if (error) {
    console.error(JSON.stringify({ event: "display_name_failed", code: error.code ?? null }));
    return {
      status: "error",
      message: "Der Name konnte nicht gespeichert werden. Bitte später erneut versuchen.",
    };
  }
  refresh();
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
