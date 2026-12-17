# Neuen Kunden anbinden

Checkliste, um eine Kunden-Landingpage ans Portal anzuschließen. Dauer: etwa 20 Minuten.

## 1. Kunde im Portal anlegen

1. Im Portal als Admin anmelden, **Kunden > Neuer Kunde**.
2. **Firmenname** eintragen. Die interne Kennung (z. B. `abdichtungsspezialisten`) entsteht automatisch daraus und steht unter **Erweitert**.
3. **E-Mail-Empfänger für neue Leads**: die Adressen beim Kunden, eine pro Zeile. Adovation bekommt automatisch eine Kopie per BCC (`ADMIN_BCC_EMAIL`), die Kunden sehen das nicht.
4. **Formularfelder** anlegen, die das Formular der Landingpage hat. Der **technische Name** (wird aus der Bezeichnung erzeugt, aufklappbar unter jedem Feld) muss genau dem Feldnamen entsprechen, den die Landingpage in `fields` schickt. Felder, die hier nicht stehen, werden verworfen und tauchen weder im Portal noch in der Mail auf.

   Beispiel Pilotkunde:

   | Technischer Name   | Bezeichnung            | Typ  |
   | ------------------ | ---------------------- | ---- |
   | `gebaeudetyp`      | Gebäudetyp             | Text |
   | `eigentum`         | Eigentumsverhältnis    | Text |
   | `problem`          | Problem                | Text |
   | `auftreten`        | Auftreten des Problems | Text |
   | `kostenuebernahme` | Kostenübernahme        | Text |

   Die Reihenfolge hier ist die Reihenfolge in Mail und Portal.

## 2. Landingpage verbinden (API-Schlüssel erzeugen)

1. Auf der Kundenseite unter **Verbindung zur Landingpage** den Namen der Landingpage eingeben (z. B. „Landingpage Keller“) und **Schlüssel erzeugen**.
2. Der Schlüssel wird **nur einmal** angezeigt. Direkt in Vercel beim Landingpage-Projekt als `PORTAL_API_KEY` eintragen (Production und Preview). Nicht per Mail oder Chat weitergeben.
3. Geht ein Schlüssel verloren oder ist er kompromittiert: neuen erzeugen, eintragen, alten **sperren**.

## 3. Landingpage anpassen

1. Dateien aus [`docs/landingpage-snippet/`](./landingpage-snippet/) ins Landingpage-Projekt kopieren.
2. `<AttributionTracker />` in `app/layout.tsx` einbinden.
3. Das Formular auf `submitLead` umstellen (siehe `components/lead-form.tsx`), Feldnamen wie in Schritt 1.4.
4. Honeypot-Feld `website` übernehmen.
5. Danke-Seite (`/danke`) erst nach erfolgreicher Antwort anzeigen (macht `lead-form.tsx` so).
6. Umgebungsvariablen in Vercel setzen: `PORTAL_URL`, `PORTAL_API_KEY`, `RESEND_API_KEY`, `LEAD_FALLBACK_EMAIL`, `LEAD_FALLBACK_FROM`.
7. Datenschutzhinweis der Landingpage um die Verarbeitung durch Adovation ergänzen (Text kommt von Alex).

## 4. Testen

1. Auf der Landingpage ein Formular mit dem Namen **„Test“** abschicken. Test-Leads werden gespeichert, aber ohne Kundenmail und im Kundenportal ausgeblendet.
2. Im Portal unter **Leads** mit „Test-Leads zeigen“ prüfen, ob der Lead angekommen ist und Felder sowie Herkunft (UTM, gclid) stimmen.
3. Einen echten Lead mit Adovation-Adresse als Empfänger durchspielen (vorübergehend als Empfänger eintragen) und das Mailformat prüfen.
4. Auf der Kundenseite unter **API-Schlüssel** steht danach „zuletzt genutzt“.

## 5. Kunden-Zugang einladen

1. Auf der Kundenseite unter **Zugänge** die E-Mail-Adresse des Mitarbeiters eingeben, **Einladen**.
2. Der Mitarbeiter bekommt eine Mail mit Link. Nach dem ersten Klick bietet das Portal an, ein Passwort festzulegen. Danach meldet er sich auf jedem Gerät mit E-Mail-Adresse und Passwort an. Ohne Passwort (oder wenn es vergessen ist) geht es weiter mit einem Anmeldelink per E-Mail.
3. Auftragsverarbeitungsvertrag mit dem Kunden abschließen (Vorlage von Alex).

## Fehlerbilder

| Antwort der Portal-API | Bedeutung                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------- |
| `401`                  | Schlüssel fehlt, ist falsch, widerrufen oder der Kunde ist inaktiv.                                           |
| `422`                  | Pflichtangaben fehlen (Telefon oder E-Mail) oder ein Pflicht-Zusatzfeld fehlt. Die Fehler stehen in `errors`. |
| `429`                  | Zu viele Anfragen (pro Besucher 5 in 10 Minuten, pro Schlüssel 300 pro Stunde).                               |
| `413`                  | Anfrage größer als 32 KB.                                                                                     |
| `5xx` / keine Antwort  | Portal gestört. Die Landingpage schickt dann die Notfall-Mail an `LEAD_FALLBACK_EMAIL`.                       |
