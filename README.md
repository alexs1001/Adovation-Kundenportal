# Adovation Kundenportal

Portal, in dem Kunden-Landingpages ihre Leads per API einliefern, Kunden nur ihre eigenen Leads sehen und Admins alles verwalten. Konzept, Datenmodell und Arbeitsweise: [`CLAUDE.md`](./CLAUDE.md).

Stack: Next.js (App Router, TypeScript strict, Tailwind) · Supabase (Postgres, Auth, RLS) · Resend · Vercel · zod · Vitest.

## Stand

**Phase 0 (Grundlage) ist fertig:** Next.js-Gerüst, Supabase-Migrationen für alle Tabellen, RLS-Policies, Seed-Daten, RLS-Tests, CI. Login, Lead-API und Oberflächen folgen in Phase 1.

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

Lokale Mails (Magic Links) landen in Mailpit: http://127.0.0.1:54324. Supabase Studio: http://127.0.0.1:54323.

### Seed-Daten

`supabase/seed.sql` legt zwei Fake-Kunden mit Beispiel-Leads an:

| Login                  | Rolle                          |
| ---------------------- | ------------------------------ |
| `admin@adovation.test` | Admin                          |
| `kunde-a@example.com`  | Kunde „Abdichtung Muster GmbH" |
| `kunde-b@example.com`  | Kunde „Dachbau Beispiel KG"    |

Datenbank zurücksetzen (Migrationen + Seed neu): `npm run db:reset`.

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

## Datenbank-Änderungen

Schema nie im Dashboard ändern. Neue Migration anlegen mit `npx supabase migration new <name>`, SQL schreiben, `npm run db:reset`, Tests laufen lassen. Bei Änderungen am Datenmodell `CLAUDE.md` im selben Commit anpassen.

## CI

`.github/workflows/ci.yml` führt bei jedem Pull Request Lint, Format-Check, Typecheck, Unit- und RLS-Tests (gegen eine in der Action gestartete lokale Supabase) und den Build aus.
