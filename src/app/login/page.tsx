import { redirect } from "next/navigation";
import { PublicShell } from "@/components/public-shell";
import { pageTitle } from "@/lib/brand";
import { getSession } from "@/lib/auth";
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
  const { error } = await searchParams;
  const session = await getSession();
  if (session) redirect("/");

  const message = typeof error === "string" ? ERRORS[error] : undefined;

  return (
    <PublicShell>
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.025em]">Anmelden</h1>
      {message && (
        <p className="bg-warn-soft text-warn mt-6 rounded-xl p-4 text-sm leading-6" role="alert">
          {message}
        </p>
      )}
      <div className="mt-6">
        <LoginForm />
      </div>
    </PublicShell>
  );
}
