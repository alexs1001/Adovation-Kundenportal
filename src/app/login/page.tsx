import { redirect } from "next/navigation";
import { pageTitle } from "@/lib/brand";
import { getSession } from "@/lib/auth";
import { safeNextPath } from "@/lib/next-path";
import { LoginForm } from "./login-form";

const ERRORS: Record<string, string> = {
  link_invalid:
    "Der Anmeldelink ist abgelaufen oder wurde schon verwendet. Bitte fordern Sie einen neuen an.",
  no_access: "Für diese E-Mail-Adresse ist kein Zugang eingerichtet. Bitte wenden Sie sich an Adovation.",
};

export const metadata = { title: pageTitle("Anmelden") };

// Every page here depends on the logged-in user, so there is no static shell to prerender.
export const instant = false;

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, next } = await searchParams;
  const session = await getSession();
  if (session) redirect("/");

  const message = typeof error === "string" ? ERRORS[error] : undefined;

  return <LoginForm next={safeNextPath(next)} notice={message} />;
}
