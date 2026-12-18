import type { ReactNode } from "react";
import type { LoginMode } from "./login-form";

type Step = { title: string; text?: ReactNode };

// Wording must match the buttons on this page and the subject/button of the login mail
// (supabase/templates/magic_link.html, subject in supabase/config.jsonc).
const LINK_STEPS: Step[] = [
  {
    title: "E-Mail-Adresse eingeben",
    text: "Nehmen Sie die Adresse, an die Adovation Ihre Einladung geschickt hat.",
  },
  { title: "Auf „Anmeldelink senden“ tippen" },
  {
    title: "Postfach öffnen",
    text: (
      <>
        Sie bekommen eine E-Mail mit dem Betreff „Ihr Anmeldelink für das Adovation Kundenportal“. Nicht da?
        Warten Sie ein bis zwei Minuten und schauen Sie auch im Spam-Ordner nach.
      </>
    ),
  },
  {
    title: "In der E-Mail auf „Jetzt anmelden“ tippen",
    text: "Das Portal öffnet sich und Sie sind angemeldet. Sie können die E-Mail auch am Handy öffnen.",
  },
];

const PASSWORD_STEPS: Step[] = [
  { title: "E-Mail-Adresse eingeben" },
  {
    title: "Passwort eingeben",
    text: "Mit „Anzeigen“ sehen Sie, was Sie getippt haben. So fallen Tippfehler sofort auf.",
  },
  { title: "Auf „Anmelden“ tippen" },
];

/** Short, always visible how-to for people who rarely log in to web portals. */
export function LoginGuide({ mode, sent }: { mode: LoginMode; sent: boolean }) {
  const steps = mode === "link" ? LINK_STEPS : PASSWORD_STEPS;
  // After the link was sent, the first two steps are done and the mailbox is next.
  const current = mode === "link" && sent ? 2 : 0;

  return (
    <section aria-labelledby="login-guide-title" className="rounded-2xl bg-zinc-50 p-5">
      <h2 id="login-guide-title" className="text-sm font-semibold">
        {mode === "link" ? "So melden Sie sich per E-Mail an" : "So melden Sie sich mit Passwort an"}
      </h2>
      <ol className="mt-4 space-y-4">
        {steps.map((step, index) => {
          const done = index < current;
          const active = index === current && sent;
          return (
            <li key={step.title} className="flex gap-3" aria-current={active ? "step" : undefined}>
              <span
                aria-hidden="true"
                className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  done
                    ? "bg-emerald-600 text-white"
                    : active
                      ? "bg-accent text-white"
                      : "border border-zinc-300 bg-white text-zinc-600"
                }`}
              >
                {done ? "✓" : index + 1}
              </span>
              <div className={`min-w-0 text-sm leading-6 ${done ? "text-muted" : ""}`}>
                <p className="font-medium">
                  <span className="sr-only">{done ? "Erledigt: " : active ? "Jetzt: " : ""}</span>
                  {step.title}
                </p>
                {step.text && !done && <p className="text-muted">{step.text}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="text-muted mt-5 space-y-2 border-t border-zinc-200 pt-4 text-sm leading-6">
        {mode === "link" ? (
          <p>
            <span className="font-medium text-zinc-900">Tipp:</span> Nach der ersten Anmeldung können Sie ein
            Passwort festlegen. Dann geht es beim nächsten Mal über „Schon einmal angemeldet?“ ohne E-Mail.
          </p>
        ) : (
          <p>
            <span className="font-medium text-zinc-900">Passwort vergessen?</span> Melden Sie sich per
            E-Mail-Link an und legen Sie danach unter „Mein Zugang“ ein neues Passwort fest.
          </p>
        )}
        <p>Kommen Sie nicht weiter? Ihr Ansprechpartner bei Adovation hilft Ihnen gern.</p>
      </div>
    </section>
  );
}
