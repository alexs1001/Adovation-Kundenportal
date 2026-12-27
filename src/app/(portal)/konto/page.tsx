import { pageTitle } from "@/lib/brand";
import { ThemeSwitch } from "@/components/theme";
import { Card, Page, PageHeader } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { skipPasswordPrompt } from "./actions";
import { NameForm } from "./name-form";
import { PasswordForm } from "./password-form";

export const metadata = { title: pageTitle("Mein Zugang") };

export default async function AccountPage({ searchParams }: PageProps<"/konto">) {
  const session = await requireSession();
  const { willkommen } = await searchParams;
  // Only offer the welcome flow to users who have no password yet.
  const welcome = willkommen === "1" && !session.hasPassword;

  return (
    <Page className="max-w-2xl space-y-5">
      <PageHeader
        title={welcome ? "Willkommen" : "Mein Zugang"}
        subtitle={`Angemeldet als ${session.email}`}
      />

      {!welcome && (
        <Card title="Ihr Name" description="So begrüßt Sie das Portal.">
          <NameForm name={session.displayName} />
        </Card>
      )}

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
            <button type="submit" className="text-muted hover:text-ink text-sm hover:underline">
              Später festlegen
            </button>
          </form>
        )}
      </Card>

      {!welcome && (
        <Card title="Darstellung" description="Gilt für dieses Gerät.">
          <ThemeSwitch className="-mx-2.5 flex min-h-10 w-full max-w-sm items-center gap-3 rounded-lg px-2.5 text-left text-sm font-medium" />
        </Card>
      )}
    </Page>
  );
}
