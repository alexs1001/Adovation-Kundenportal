# Adovation Kundenportal

Portal, in dem Kunden-Landingpages ihre Leads per API einliefern, Kunden nur ihre eigenen Leads sehen und Admins alles verwalten. Konzept, Datenmodell und Arbeitsweise: [`CLAUDE.md`](./CLAUDE.md).

Stack: Next.js (App Router, TypeScript strict, Tailwind) · Supabase (Postgres, Auth, RLS) · Resend · Vercel · zod · Vitest.

## Stand

- **Phase 0 (Grundlage):** Next.js-Gerüst, Supabase-Migrationen, RLS-Policies, Seed-Daten, RLS-Tests, CI.
- **Phase 1 (MVP):** Login per Magic Link oder Passwort, Lead-API `POST /api/leads`, Benachrichtigungsmail, Kunden- und Admin-Ansicht, Landingpage-Snippet, Anleitungen. Offen ist nur das Deployment, das Alex' Konten braucht: [`docs/produktion.md`](./docs/produktion.md).
- **Kundenportal 2.0:** Dashboard als Startseite, neue Navigation mit Suche über Strg+K bzw. ⌘K, neues Design und Bewegungssystem. Regeln in `CLAUDE.md`, Abschnitt „Kundenportal 2.0“.
- **Oberfläche überarbeitet:** verständlichere Texte, klarere Gliederung, Filter wirken sofort. Vorher/Nachher: [`docs/screenshots/ui-ueberarbeitung/`](./docs/screenshots/ui-ueberarbeitung/).
- **Kunden löschen:** Admins können auf der Kundenseite ganz unten einen Kunden mit allen Leads, Zugängen und Landingpage-Verbindungen endgültig löschen (Bestätigung mit der internen Kennung).

Weitere Doku: [Neuen Kunden anbinden](./docs/onboarding-neuer-kunde.md) · [Landingpage-Snippet](./docs/landingpage-snippet/README.md)

## Demo zum Verschicken

`/demo` (live: `https://portal.adovation.de/demo`) zeigt das Portal aus Kundensicht mit erfundenen Daten, ohne Login und ohne Verbindung zur Datenbank. Gespeichert wird nichts. Aufbau und Regeln: `CLAUDE.md`, Abschnitt „Demo zum Verschicken“.

## Voraussetzungen

- Node.js 22 oder neuer
- Docker (für die lokale Supabase-Instanz)

Die Supabase CLI ist als Dev-Abhängigkeit installiert und läuft über `npx supabase …`.

## Lokales Setup

```bash
npm install
npm run db:start          # startet Supabase lokal, spielt Migrationen + Seed ein
npx supabase status       # zeigt lokale URL und Schlüssel
cp .env.example .env.local
```

In `.env.local` eintragen (Werte aus `npx supabase status`):

| Variable                                           | Woher                                          |
| -------------------------------------------------- | ---------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`                         | `API URL`, lokal `http://127.0.0.1:54321`      |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`                    | `anon key` / `Publishable key`                 |
| `SUPABASE_SERVICE_ROLE_KEY`                        | `service_role key` / `Secret key` (nur Server) |
| `NEXT_PUBLIC_APP_URL`                              | `http://localhost:3000`                        |
| `RESEND_API_KEY`, `ADMIN_BCC_EMAIL`, `CRON_SECRET` | erst ab Phase 1 nötig                          |

Dann:

```bash
npm run dev               # http://localhost:3000
```

Lokale Mails (Magic Links) landen in Mailpit: http://127.0.0.1:54324. Beim ersten Link-Login fragt das Portal nach einem Passwort (überspringbar); danach geht die Anmeldung auch mit Passwort. Supabase Studio: http://127.0.0.1:54323.

### Seed-Daten

`supabase/seed.sql` legt zwei Fake-Kunden mit Beispiel-Leads an:

| Login                  | Rolle                          |
| ---------------------- | ------------------------------ |
| `admin@adovation.test` | Admin                          |
| `kunde-a@example.com`  | Kunde „Abdichtung Muster GmbH" |
| `kunde-b@example.com`  | Kunde „Dachbau Beispiel KG"    |

Datenbank zurücksetzen (Migrationen + Seed neu): `npm run db:reset`.

Lokale API-Schlüssel aus dem Seed (nur gegen die lokale Datenbank gültig):

```bash
curl -X POST http://localhost:3000/api/leads \
  -H "Authorization: Bearer adv_live_seedKeyClientA_localDevelopmentOnly_000000A" \
  -H "Content-Type: application/json" \
  -d '{"name":"Max Muster","phone":"0170 1234567","fields":{"problem":"Feuchter Keller"}}'
```

Kunde B: `adv_live_seedKeyClientB_localDevelopmentOnly_000000B`.

## Befehle

| Befehl                            | Zweck                                              |
| --------------------------------- | -------------------------------------------------- |
| `npm run dev`                     | Entwicklungsserver                                 |
| `npm run build`                   | Produktions-Build                                  |
| `npm run lint`                    | ESLint                                             |
| `npm run format` / `format:check` | Prettier                                           |
| `npm run typecheck`               | TypeScript                                         |
| `npm test`                        | alle Tests (Unit + RLS, braucht laufende Supabase) |
| `npm run test:unit`               | nur Unit-Tests                                     |
| `npm run test:rls`                | nur RLS-Tests                                      |

## RLS-Tests

`supabase/tests/rls.test.ts` verbindet sich direkt mit der lokalen Datenbank (`postgresql://postgres:postgres@127.0.0.1:54322/postgres`, überschreibbar mit `SUPABASE_DB_URL`), legt in jedem Test eigene Fixtures an, wechselt wie PostgREST auf die Rolle `authenticated` bzw. `anon` mit JWT-Claims und rollt am Ende alles zurück. Geprüft wird u. a.:

- Kunde A sieht, ändert und löscht keine Leads von Kunde B.
- Kunden ändern an eigenen Leads nur `status`, `deal_value`, `closed_at`.
- `api_keys` ist für Kunden weder lesbar noch beschreibbar.
- Verlauf (`lead_events`) nur für sichtbare Leads, nur im eigenen Namen, nicht nachträglich änderbar.
- Kunden können sich nicht selbst zum Admin machen.
- Admin sieht alles, anonyme Anfragen sehen nichts.

### RLS-Tests ohne Docker

Falls Docker nicht verfügbar ist, lassen sich die Tests gegen ein normales Postgres (16+) ausführen. `scripts/db/supabase-shim.sql` bildet dafür die benötigten Supabase-Teile (Rollen, `auth.users`, `auth.uid()`) nach. **Nur für Tests, nie auf einer echten Supabase-Datenbank ausführen.**

```bash
createdb portal_test
for f in scripts/db/supabase-shim.sql supabase/migrations/*.sql supabase/seed.sql; do
  psql postgresql://postgres:postgres@127.0.0.1:5432/portal_test -v ON_ERROR_STOP=1 -f "$f"
done
SUPABASE_DB_URL=postgresql://postgres:postgres@127.0.0.1:5432/portal_test npm run test:rls
```

## E2E-Tests

`e2e/portal.spec.ts` spielt den ganzen Weg durch: Lead per API einliefern, als Kunde A per Magic Link (aus Mailpit) anmelden, Lead bearbeiten, Zugriff auf Kunde B prüfen, als Admin Schlüssel erzeugen und sperren, Filter wirken ohne Knopf. `e2e/password.spec.ts` prüft Passwort festlegen nach dem ersten Link-Login und die Anmeldung mit Passwort (Seed-Nutzer `kunde-a2@example.com`). Voraussetzung: `npm run db:reset`, `.env.local` mit den lokalen Werten, `npm run build && npm start`, dann `npm run test:e2e`. Die CI macht das automatisch im Job „End-to-end“.

## Heute zu tun

`/heute` zeigt, wer einen Anruf braucht: überfällige und heute fällige Wiedervorlagen, dann neue Leads. Das Datum wird am Lead unter „Wann geht es weiter?“ gesetzt. Regeln in `CLAUDE.md`, Abschnitt „Heute zu tun“ mit Wiedervorlage. Die Migration `20261222004500_follow_ups.sql` muss vor dem Deploy eingespielt sein.

## Pipeline-Board

Leads als Karten unter `/leads/board` (Umschalter „Liste | Board“): Karten von „Neu“ bis „Auftrag“ ziehen oder über die Pfeile verschieben. Details in `CLAUDE.md`, Abschnitt „Pipeline-Board“.

## Rundgang

Neue Zugänge werden beim ersten Anmelden einmal durch das Portal geführt; „Rundgang starten“ (im Konto-Menü, am Handy unter „Mehr“) wiederholt das. Schritte und Texte: `src/lib/tour/steps.ts`. Details in `CLAUDE.md`, Abschnitt „Rundgang“.

## Kampagnen und Website

Zwei getrennte Bereiche je Kunde: **Kampagnen** (mit eigenem Namen, darin Landingpages: Besucher, Anfragen, Absprung je Schritt, Aufträge) und **Website** (Besucher, beliebte Seiten, Herkunft). Snippet `public/t.js`, Endpunkt `POST /api/track`. Anbinden, Zählweise und Endpunkt: [`docs/page-performance.md`](docs/page-performance.md). Der Seed enthält 60 Tage Beispieldaten für „Abdichtung Muster GmbH“.

## Ankündigungen an Kunden

Admins schreiben unter **Ankündigungen** allen oder einzelnen Kunden. Die Ankündigung öffnet sich groß auf dem Dashboard des Kunden, bis er „Verstanden“ antippt; unter „Ankündigungen“ bleibt sie nachlesbar. Details in `CLAUDE.md`, Abschnitt „Kampagnen, Website, Nachrichten“.

## Chat

Unter **Chat** schreiben Adovation und jeder Kunde miteinander, bei Bedarf in mehreren Kanälen je Kunde, mit Bildern und Dateien (bis 4 MB). Wer eine Nachricht nicht gleich liest, bekommt eine E-Mail. Dateien liegen im privaten Supabase-Bucket `chat-files`, den die App beim ersten Hochladen anlegt. Details in `CLAUDE.md`, Abschnitt „Chat“.

## Push aufs Handy

Unter „Push aufs Handy“ (Konto-Menü, `/handy`) schaltet jeder Nutzer Push-Nachrichten für neue Leads ein. Auf dem iPhone muss das Portal dafür auf dem Home-Bildschirm liegen. Braucht `MAIL_LINK_SECRET` (daraus werden die Push-Schlüssel abgeleitet) und die Migration `20261222010000_push_subscriptions.sql`. Details in `CLAUDE.md`, Abschnitt „Push aufs Handy“.

## Sicherheit

Der Inhaber-Zugang steht in `protected_accounts` und kann weder in der App noch über die Datenbank gelöscht, herabgestuft oder gesperrt werden (Details in `CLAUDE.md`, Abschnitt „Sicherheitsprüfung“). Sicherheits-Header setzt `next.config.ts`.

## Datenbank-Änderungen

Schema nie im Dashboard ändern. Neue Migration anlegen mit `npx supabase migration new <name>`, SQL schreiben, `npm run db:reset`, Tests laufen lassen. Bei Änderungen am Datenmodell `CLAUDE.md` im selben Commit anpassen.

## CI

`.github/workflows/ci.yml` führt bei jedem Pull Request zwei Jobs aus:

1. Lint, Format-Check, Typecheck, Unit- und RLS-Tests (gegen eine in der Action gestartete lokale Supabase), Build.
2. End-to-end: komplette lokale Supabase (Datenbank, Auth, REST, Mailpit), App-Build, Playwright.
