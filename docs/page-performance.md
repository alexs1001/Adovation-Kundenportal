# Page-Performance: Kundenseite anbinden

Der Reiter „Page-Performance“ zeigt, wie gut die Landingpages und Funnels eines Kunden konvertieren: Besucher, CTA-Klickrate, Formular-Abschlussrate, Buchungen, Gesamt-Conversion, Funnel, Verlauf und Aufschlüsselung nach Quelle, Gerät und A/B-Variante. Er ersetzt die Statistiken aus Perspective.

Admins finden ihn auf der Kundenseite (Reiter neben „Übersicht“). Auf der Admin-Startseite zeigt „Angebundene Seiten“ alle Seiten aller Kunden mit Besuchern und Conversion der letzten 7 Tage und warnt, wenn eine Seite keine Domain hat oder seit 3 Tagen nichts mehr meldet.

Mitarbeiter des Kunden sehen den Reiter erst, wenn ein Admin ihn freischaltet: Kundenseite → „Was der Kunde sieht“ → „Page-Performance“ (Standard: aus). Dort lässt sich auch die „Auswertung“ ein- oder ausschalten (Standard: an).

## In 4 Schritten anbinden

1. **Seite anlegen:** Portal → Kunden → Kunde → Karte „Seiten-Tracking“ → „Neue Seite messen“. Bezeichnung eintragen (z. B. „Landingpage Demo-Anfrage“).
2. **Domain eintragen:** im selben Formular, z. B. `www.beispiel.de`. `www.` und die Adresse ohne `www.` gelten als dieselbe Seite, andere Subdomains nicht. **Ohne Domain wird nichts gezählt**, das Portal weist die Events ab. Die Domain lässt sich später unter „Bezeichnung und Domains ändern“ ergänzen.
3. **Snippet einbauen:** Das Portal zeigt das Snippet mit der passenden `site_id` zum Kopieren an. Es kommt auf **jede Seite des Funnels** in den `<head>`:

   ```html
   <script defer src="https://portal.adovation.de/t.js" data-site="SITE_ID"></script>
   ```

   Hat die Landingpage eine Content-Security-Policy, braucht sie `script-src https://portal.adovation.de` und `connect-src https://portal.adovation.de`.

4. **Prüfen:** Seite im Browser öffnen, nach ein paar Sekunden im Reiter „Page-Performance“ auf „7 Tage“ schauen. Solange noch nie ein Besuch ankam, zeigt der Reiter die Anleitung mit Snippet.

## Was das Snippet macht

`public/t.js`, unter 2 KB, ohne Abhängigkeiten, setzt keine Cookies und speichert nichts im Browser.

- Zählt beim Laden automatisch einen Seitenaufruf (`page_view`, Schritt = Pfad).
- Hängt sich an `window.dataLayer.push` (auch Events, die schon vor dem Laden im `dataLayer` lagen) und übersetzt:

  | dataLayer-Event                                                                                               | Portal-Event                       |
  | ------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
  | `page_step_view` mit `page_name` (z. B. „Landingpage“, „Demo-Anfrage“, „Assessment-Anfrage“, „Termin buchen“) | `step_view`, Schritt = `page_name` |
  | `lead_form_submit`                                                                                            | `form_submit`                      |
  | `calendly_termin_gebucht`                                                                                     | `booking`                          |

- Schickt mit: Pfad (ohne Query-String), Domain der verweisenden Seite, `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` (A/B-Variante), Gerät (Handy/Computer).
- Versand per `navigator.sendBeacon`, sonst `fetch` mit `keepalive`.

Die Landingpage muss für die Schritte nichts weiter tun, wenn sie die obigen `dataLayer`-Events schon sendet (so wie die elastic.io-Landingpage).

## Schritte im Detail

Wie bei Perspective zeigt der Reiter jeden einzelnen Schritt des Funnels, auch Quiz-Fragen, sofern die Seite für jede Frage ein `page_step_view` mit eigenem `page_name` sendet (z. B. „Quiz: Gebäudetyp“, „Quiz: Problem“). Pro Schritt: Besucher, Anteil vom Start, wie viele weitergehen, wie viele hier abspringen (Zahl und Prozent) und die durchschnittliche Zeit bis zum nächsten Schritt. Der Schritt mit der höchsten Absprungrate (nach der ersten Seite) ist als „Größter Engpass“ markiert. „Funnel im Vergleich“ zeigt dieselben Schritte getrennt nach Gerät, Quelle oder A/B-Variante.

Sendet eine Seite keine `page_step_view`-Events, sind ihre Seitenpfade die Schritte.

## Wie gezählt wird

- **Besucher** = eindeutige Besucher pro Tag. Das Portal bildet dafür `sha256(IP + User-Agent + Tagessalz + site_id)`. Das Salz entsteht täglich neu (Berliner Zeit) und das vom Vortag wird gelöscht; IP und User-Agent werden nicht gespeichert. Ein Besucher, der an zwei Tagen kommt, zählt zweimal.
- Jeder Besuch zählt für jede Stufe bis zur weitesten, die er erreicht hat: Landingpage → Formularseite → Formular abgeschickt → Terminseite → Termin gebucht.
- Welche Stufe eine Seite ist, ergibt sich aus dem Schrittnamen bzw. Pfad (Funktion `page_stage` in der Datenbank): enthält er „anfrage“, „formular“, „assessment“ oder „kontakt“ → Formularseite; „termin“, „buchen“, „calendly“ oder „booking“ → Terminseite; „gebucht“ → gebucht; alles andere → Landingpage. `form_submit` und `booking` sind immer Stufe 2 bzw. 4.
- Quelle, Gerät und A/B-Variante kommen vom ersten Aufruf des Besuchs. Quelle ist `utm_source`, sonst die verweisende Domain, sonst „Direkt / unbekannt“.
- Sendet eine Seite nie Buchungs-Schritte, blendet der Reiter die Termin-Stufen aus und die Gesamt-Conversion bezieht sich auf abgeschickte Formulare.
- Zeiträume: Heute, Gestern, 7/30/90 Tage oder eigener Zeitraum, immer ganze Berliner Tage. Verglichen wird mit dem gleich langen Zeitraum davor; „Heute“ läuft noch und wird deshalb mit gestern bis zur gleichen Uhrzeit verglichen. Bei einem einzelnen Tag entfällt der Verlauf pro Tag.
- Bots (User-Agent), fremde Domains und mehr als 60 Events pro Besucher in 10 Minuten werden nicht gezählt.

## Endpunkt

`POST https://portal.adovation.de/api/track`, Body als JSON (Content-Type `text/plain` oder `application/json`, höchstens 4 KB):

```json
{
  "site_id": "SITE_ID",
  "event": "page_view | step_view | form_submit | booking",
  "step": "Demo-Anfrage",
  "path": "/demo-anfrage",
  "referrer": "www.google.de",
  "utm_source": "google",
  "utm_medium": "cpc",
  "utm_campaign": "…",
  "utm_content": "variante-b",
  "device": "mobile | desktop",
  "timestamp": 1766000000000
}
```

Antworten: `204` angenommen (auch für herausgefilterte Bots), `400` ungültig, `403` Domain nicht freigegeben, `404` unbekannte `site_id`, `413`, `415`, `429`. Gespeichert wird die Eingangszeit des Servers, nicht `timestamp`. CORS-Header gibt es nur für die beim Kunden hinterlegten Domains.

## Datenschutz

Keine Cookies, keine IP-Adressen, kein Fingerprint über Tage hinweg; Speicherung in Supabase Frankfurt. Trotzdem gehört ein kurzer Absatz in die Datenschutzerklärung der Landingpage (Reichweitenmessung durch Adovation als Auftragsverarbeiter, ohne Cookies). Den Text liefert Alex bzw. der Kunde.

Wie lange Besuchsdaten aufbewahrt werden, ist noch offen (wie bei den Leads, siehe CLAUDE.md Abschnitt 11). Löschen einer Seite im Portal löscht alle ihre Besuchsdaten.

## Lokal testen

Der Seed legt für „Abdichtung Muster GmbH“ die Seite `abdichtung-muster-seed01` mit 60 Tagen Beispieldaten an (Domains `abdichtung-muster.example` und `localhost`). Eine lokale HTML-Datei mit dem Snippet (`src="http://localhost:3000/t.js"`), über `npx serve` o. ä. auf `localhost` geöffnet, schickt damit echte Events an das lokale Portal.
