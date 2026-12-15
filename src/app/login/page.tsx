import Image from "next/image";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginForm } from "./login-form";

const ERRORS: Record<string, string> = {
  link_invalid:
    "Der Anmeldelink ist abgelaufen oder wurde schon verwendet. Bitte fordern Sie einen neuen an.",
  no_access: "Für diese E-Mail-Adresse ist kein Zugang eingerichtet. Bitte wenden Sie sich an Adovation.",
};

// Every page here depends on the logged-in user, so there is no static shell to prerender.
export const instant = false;

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const session = await getSession();
  if (session) redirect("/");

  const message = typeof error === "string" ? ERRORS[error] : undefined;

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-16">
      <Image
        src="/adovation-logo.png"
        alt="adovation. Performance Marketing"
        width={1063}
        height={226}
        priority
        className="h-auto w-36"
      />
      <h1 className="mt-10 text-2xl font-semibold tracking-tight">Anmelden</h1>
      <p className="text-muted mt-2 text-sm leading-6">
        Geben Sie Ihre E-Mail-Adresse ein. Sie erhalten einen Link, mit dem Sie sich ohne Passwort anmelden.
      </p>
      {message && (
        <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900" role="alert">
          {message}
        </p>
      )}
      <div className="mt-6">
        <LoginForm />
      </div>
    </main>
  );
}
