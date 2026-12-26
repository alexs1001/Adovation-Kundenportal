import type { CodeCheck } from "./site-check";

/** State of the connection as the portal shows it: three ticks with what to do next. Pure. */

export interface ConnectionState {
  /** Null when a visit already proves that the code works. */
  code: CodeCheck | null;
  firstVisitAt: string | null;
  lastLeadAt: string | null;
}

export interface CheckItem {
  key: "code" | "visit" | "lead";
  label: string;
  done: boolean;
  /** What is missing, or since when it works. */
  text: string;
}

function codeHint(code: CodeCheck | null): string {
  switch (code?.state) {
    case "moved":
      return `Die Seite leitet auf ${code.host} weiter. Tragen Sie diese Adresse unten in den Einstellungen ein.`;
    case "unreachable":
      return code.status
        ? `Die Seite antwortet mit Fehler ${code.status}. Stimmt die Adresse, und ist die Seite veröffentlicht?`
        : "Die Seite ist nicht erreichbar. Stimmt die Adresse, und ist die Seite veröffentlicht?";
    default:
      return "Der Code ist noch nicht auf der Seite. Wurde die Anleitung umgesetzt und die Seite neu veröffentlicht?";
  }
}

export function checkItems(
  s: ConnectionState,
  site: { kind: "landing_page" | "website"; hasKey: boolean },
  formatDate: (iso: string) => string,
): CheckItem[] {
  const visited = s.firstVisitAt !== null;
  const found = visited || s.code?.state === "found";
  return [
    {
      key: "code",
      label: "Code gefunden",
      done: found,
      text: found ? "Der Code ist auf der Seite eingebaut." : codeHint(s.code),
    },
    {
      key: "visit",
      label: "Erster Besuch gezählt",
      done: visited,
      text: visited
        ? `Gezählt seit ${formatDate(s.firstVisitAt!)}.`
        : found
          ? "Öffnen Sie die Seite einmal selbst im Browser, am besten ohne Werbeblocker."
          : "Kommt von selbst, sobald der Code eingebaut ist.",
    },
    {
      key: "lead",
      label:
        site.kind === "website"
          ? "Test-Anfrage angekommen (nur mit Kontaktformular)"
          : "Test-Lead angekommen",
      done: s.lastLeadAt !== null,
      text: s.lastLeadAt
        ? `Zuletzt am ${formatDate(s.lastLeadAt)}.`
        : site.hasKey
          ? "Schicken Sie das Formular mit dem Namen „Test“ ab. Der Kunde bekommt davon nichts mit. Kommt nichts an, wurde die Seite nach dem Eintragen des Schlüssels meist noch nicht neu veröffentlicht."
          : "Dafür fehlt noch der geheime Schlüssel, siehe unten.",
    },
  ];
}

/** A website works without a contact form, a landing page does not. */
export const isConnected = (items: CheckItem[], kind: "landing_page" | "website") =>
  items.every((i) => i.done || (kind === "website" && i.key === "lead"));
