import { Card } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { skipPasswordPrompt } from "./actions";
import { PasswordForm } from "./password-form";

export const metadata = { title: "Mein Zugang · Adovation Kundenportal" };

export default async function AccountPage({ searchParams }: PageProps<"/konto">) {
  const session = await requireSession();
  const { willkommen } = await searchParams;
  // Only offer the welcome flow to users who have no password yet.
  const welcome = willkommen === "1" && !session.hasPassword;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{welcome ? "Willkommen" : "Mein Zugang"}</h1>
        <p className="text-muted mt-1 text-sm">Angemeldet als {session.email}</p>
      </div>

      <Card
        title={
          welcome ? "Passwort festlegen" : session.hasPassword ? "Passwort ändern" : "Passwort festlegen"
        }
        description={
          welcome
            ? "Mit einem Passwort melden Sie sich künftig auf jedem Gerät direkt an, zum Beispiel auf Handy und Computer. Der Anmeldelink per E-Mail funktioniert weiterhin."
            : session.hasPassword
              ? "Ihr neues Passwort gilt sofort. Passwort vergessen? Auf der Anmeldeseite einen Anmeldelink anfordern und hier ein neues festlegen."
              : "Sie melden sich bisher nur mit einem Link per E-Mail an. Mit einem Passwort geht es auf jedem Gerät direkt."
        }
      >
        <PasswordForm email={session.email} welcome={welcome} hasPassword={session.hasPassword} />
        {welcome && (
          <form action={skipPasswordPrompt} className="mt-4">
            <button type="submit" className="text-muted text-sm hover:text-zinc-900 hover:underline">
              Später festlegen
            </button>
          </form>
        )}
      </Card>
    </div>
  );
}
