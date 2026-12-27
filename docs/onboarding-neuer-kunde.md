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

5. **Was der Kunde gebucht hat**: Kampagnen, Website oder beides einschalten. Nur diese Bereiche erscheinen im Menü des Kunden.

## 2. Landingpage anbinden

1. Beim Kunden im Reiter **Kampagnen** eine Kampagne mit eigenem Namen anlegen (z. B. „Keller abdichten Frühjahr“).
2. In der Kampagne Name und Webadresse der Landingpage eintragen, **Landingpage anbinden**.
3. **Anleitung kopieren** und im Projekt der Landingpage in Claude einfügen. Sie enthält Zählcode, Schritte und das Senden der Leads mit den Formularfeldern aus Schritt 1.4, aber keinen Schlüssel.
4. **Schlüssel erzeugen**. Er wird **nur einmal** angezeigt. Direkt in Vercel beim Landingpage-Projekt als `PORTAL_API_KEY` eintragen, dazu `PORTAL_URL`, und neu veröffentlichen. Nicht per Mail oder Chat weitergeben. Geht er verloren: neuen erzeugen, eintragen, alten **sperren**.
5. Datenschutzhinweis der Landingpage um die Verarbeitung durch Adovation ergänzen (Text kommt von Alex).

Wer die Anbindung selbst programmiert, findet ein Beispiel in [`docs/landingpage-snippet/`](./landingpage-snippet/).

## 3. Website anbinden

Reiter **Website** beim Kunden, Name und Adresse eintragen. Zum Zählen reicht eine Zeile Code. Das Kontaktformular lässt sich mit eigenem Schlüssel genauso anbinden wie bei einer Landingpage. Liegt eine Landingpage unter der Adresse der Website (z. B. `/keller`), zählt sie nur bei ihrer Kampagne.

## 4. Testen

1. Auf der Seite der Landingpage im Portal zeigt **Kommt alles an?** live drei Haken: Code gefunden, erster Besuch gezählt, Test-Lead angekommen. Fehlt einer, steht darunter, was zu tun ist.
2. Für den Test-Lead das Formular mit dem Namen **„Test“** abschicken. Test-Leads werden gespeichert, aber ohne Kundenmail und im Kundenportal ausgeblendet.
3. Unter **Leads** mit „Test-Leads zeigen“ prüfen, ob Felder und Herkunft (UTM, gclid) stimmen.
4. Einen echten Lead mit Adovation-Adresse als Empfänger durchspielen (vorübergehend als Empfänger eintragen) und das Mailformat prüfen.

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
