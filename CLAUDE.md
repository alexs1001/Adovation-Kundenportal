# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Adovation Kundenportal – Projektkonzept

> Dieses Dokument ist die Grundlage für die Arbeit an diesem Repo. Lies es vollständig, bevor du Code schreibst.
> Sprache der Oberfläche und der E-Mails: **Deutsch**. Code, Variablen, Commits, Kommentare: **Englisch**.

@AGENTS.md

---

## 0. Kurzreferenz für die Entwicklung

### Befehle

```bash
npm run dev                 # http://localhost:3000 (braucht .env.local, siehe README)
npm run db:start            # lokale Supabase (Docker): Migrationen + Seed
npm run db:reset            # Migrationen + seed.sql neu einspielen
npm run lint && npm run format:check && npm run typecheck   # typecheck = next typegen + tsc
npm test                    # Unit + RLS (RLS braucht laufende Datenbank)
npm run test:unit           # nur src/**/*.test.ts, ohne Datenbank
npm run test:rls            # nur supabase/tests/**, gegen Postgres
npx vitest run src/lib/leads/ingest.test.ts        # eine Datei
npx vitest run --project unit -t "honeypot"         # Tests nach Name
npm run build && npm start && npm run test:e2e      # Playwright (e2e/), braucht db:reset + lokale Mailpit
npx supabase migration new <name>                   # neue Migration
```

Die CI (`.github/workflows/ci.yml`) führt Lint, Format-Check, Typecheck, Unit- und RLS-Tests, Build und in einem zweiten Job die E2E-Tests gegen eine lokale Supabase aus. Vor einem PR mindestens Lint, Format-Check, Typecheck und `test:unit` lokal grün haben.

**Ohne Docker** (z. B. im Cloud-Container, wo die Supabase-Images nicht ladbar sind): RLS-Tests gegen ein normales Postgres 16 mit `scripts/db/supabase-shim.sql` laufen lassen, Befehle im README unter „RLS-Tests ohne Docker“. Der Shim nie gegen eine echte Supabase-Datenbank ausführen. E2E-Tests laufen dann nur in der CI.

### Architektur im Überblick

- **Drei Supabase-Clients**, je nach Vertrauensstufe: `src/lib/supabase/server.ts` (eingeloggter Nutzer, RLS greift; Standard für Seiten und Server Actions), `admin.ts` (Service Role, `server-only`, umgeht RLS; nur für Lead-Einlieferung, Cron, Mail-Links, Einladungen), `browser.ts` (nur Anon-Key). Berechtigungen gehören in RLS-Policies bzw. Trigger der Migrationen, nicht nur in die App.
- **Auth-Fluss:** `src/proxy.ts` (Next 16: Middleware heißt „proxy“) erneuert die Session und schickt Nicht-Angemeldete auf `/login`; `/api/*` ist ausgenommen. In Seiten/Actions `requireSession()` / `requireAdmin()` aus `src/lib/auth.ts` verwenden.
- **Testbare Kernlogik mit injizierten Abhängigkeiten:** `src/lib/leads/ingest.ts` und `reminder-job.ts` enthalten die Abläufe und bekommen alle I/O (Datenbank, Mail, Log) als `deps`, die Uhrzeit als Parameter. Die Produktions-Verdrahtung steht in `ingest-deps.ts` / `reminder-deps.ts`; die Route-Handler sind dünn. Neue Logik mit I/O genauso aufbauen, damit Unit-Tests ohne Datenbank auskommen.
- **Datenbank-Funktionen statt Mehrfach-Queries:** Statuswechsel + Verlauf (`set_lead_status`), Kennzahlen (`lead_stats`, `lead_report`, `lead_monthly`) und Rate-Limit (`hit_rate_limit`) sind Postgres-Funktionen in `supabase/migrations/`. Sie werden in `supabase/tests/functions.test.ts` getestet. Eine Signatur ändern heißt: neue Migration (alte nie editieren) plus `src/lib/database.types.ts` von Hand nachziehen.
- **RLS-Tests** (`supabase/tests/db.ts`) laufen direkt über `pg` in einer Transaktion, die immer zurückgerollt wird, und wechseln wie PostgREST per JWT-Claims auf `authenticated`/`anon`. Fixtures legt jeder Test selbst an.
- **Umgebungsvariablen** nur über `src/lib/env.ts` (zod) lesen: `publicEnv()` bzw. `parseServerEnv(process.env, [...])` mit den tatsächlich benötigten Schlüsseln, damit fehlende optionale Dienste (Resend, `MAIL_LINK_SECRET`) nur die betroffene Funktion abschalten.
- **Next.js 16 mit `cacheComponents`:** Seiten mit Nutzerdaten brauchen `export const instant = false` oder `await connection()`. `notFound()` liefert wegen Streaming HTTP 200. Vor Next-APIs die Doku in `node_modules/next/dist/docs/` lesen (siehe AGENTS.md).
- **UI-Bausteine** in `src/components/ui.tsx` (`PageHeader`, `Card`, `StatStrip`, `Pill`, Button-/Input-Klassen) wiederverwenden, Farben nur über die Tokens aus `src/app/globals.css` (nie `zinc-*`, `bg-white` usw., sonst bricht der dunkle Modus). Details in Abschnitt 13 „Kundenportal 2.0“, Begriffe unter „Oberfläche überarbeitet“.

---

## 1. Worum es geht

**Adovation** (Inhaber: Alexander Schmidt, Partner: Oscar) betreibt Google-Ads-Kampagnen und baut Landingpages für Handwerks- und Baubetriebe. Die Kunden zahlen teils auf Provisionsbasis. Bisher laufen Leads als Benachrichtigungsmail in ein Gmail-Postfach und werden dort von Hand an den Kunden weitergeleitet. Das ist langsam, fehleranfällig und gibt den Kunden keinen Überblick.

**Ziel dieses Projekts:** Ein Kundenportal, in dem

1. jede Kunden-Landingpage ihre Leads **automatisch** an eine zentrale Stelle schickt,
2. jeder Kunde sich einloggt und **nur seine eigenen Leads** sieht und bearbeitet,
3. Alex und Oscar als Admins **alle Kunden und Leads** sehen und Kunden verwalten,
4. Adovation daraus ablesen kann, **welche Anzeige zu welchem Lead und welchem Auftrag** geführt hat.

Das Portal ersetzt den manuellen Gmail-Weiterleitungs-Workflow und wird später die Datengrundlage für Reporting und den Rückkanal zu Google Ads (Offline-Conversions).

### Nicht-Ziele (vorerst)

- Kein Abrechnungs-/Rechnungssystem
- Kein Ticketsystem (ein Chat mit Kunden kam 2026-12-26 auf Wunsch von Alex dazu, Abschnitt 13 „Chat“)
- Keine Anzeigenverwaltung (das läuft in Google Ads)
- Kein Landingpage-Baukasten: Landingpages sind eigene, selbst gecodete Next.js-Projekte, getrennt von diesem Repo

---

## 2. Beteiligte und Rollen

| Rolle                  | Wer                         | Darf                                                                             |
| ---------------------- | --------------------------- | -------------------------------------------------------------------------------- |
| `admin`                | Alex, Oscar                 | Alles: Kunden anlegen, API-Schlüssel erzeugen, alle Leads sehen, Nutzer einladen |
| `client`               | Mitarbeiter eines Kunden    | Nur Leads des eigenen Kunden sehen, Status ändern, Notizen schreiben             |
| Landingpage (Maschine) | pro Kunde ein API-Schlüssel | Nur Leads für den eigenen Kunden **einliefern**, nichts lesen                    |

Erster realer Kunde (Pilot): **Abdichtungsspezialisten** (Abdichtung/Bautenschutz). Dessen neue Landingpage wird als Erstes angebunden. Aktuelle Lead-Felder dort: Name, Telefonnummer, E-Mail, Postleitzahl, Gebäudetyp, Eigentumsverhältnis (z. B. Eigentümer), Problem, Auftreten des Problems, Kostenübernahme.

---

## 3. Architektur

```
Besucher → Landingpage (Next.js, Vercel)
             └─ Server-Route /api/lead  (hält den Kunden-API-Schlüssel)
                  └─ POST https://portal.adovation.de/api/leads   [Bearer <Kundenschlüssel>]
                        ├─ Schlüssel prüfen → client_id bestimmen
                        ├─ Eingabe validieren (zod), Spam prüfen
                        ├─ Lead in Supabase (Postgres) speichern
                        └─ Benachrichtigungsmail an Kunden (Resend)

Kunde / Admin → Portal (Next.js, Vercel) → Supabase Auth + Row Level Security
```

**Stack (festgelegt):**

- Next.js (App Router) + TypeScript (strict) + Tailwind CSS
- Supabase: Postgres, Auth (E-Mail-Magic-Link und Passwort), Row Level Security
- Resend für E-Mails
- Vercel fürs Hosting, GitHub fürs Repo
- zod für Validierung
- Region der Supabase-Datenbank: **EU (Frankfurt)**

**Grundregel:** Der Browser des Besuchers oder Kunden bekommt niemals einen geheimen Schlüssel zu sehen. Die Landingpage spricht ausschließlich über ihre eigene Server-Route mit dem Portal und hat keinen Datenbankzugriff.

---

## 4. Datenmodell (Supabase / Postgres)

Alle Tabellen mit RLS aktiviert. Migrationen als SQL-Dateien unter `supabase/migrations/`, nie von Hand im Dashboard ändern.

Maßgeblich ist der Stand in `supabase/migrations/`. Die Übersicht unten ist die Kurzfassung; Ergänzungen gegenüber dem ursprünglichen Konzept stehen in Abschnitt 13.

```sql
-- Kunden
create table clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  notification_emails text[] not null default '{}',   -- Empfänger der Lead-Mails
  field_config jsonb not null default '[]',            -- welche Zusatzfelder der Kunde hat (Label, Typ, Pflicht)
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Schlüssel der Landingpages (nur Hash speichern!)
create table api_keys (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  key_hash text unique not null,        -- SHA-256 des Schlüssels
  key_prefix text not null,             -- erste 8 Zeichen, zur Anzeige
  label text,                           -- z. B. "Landingpage Keller"
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

-- Portal-Nutzer
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','client')),
  client_id uuid references clients(id),                -- Pflicht bei role='client'
  full_name text,
  created_at timestamptz not null default now(),
  check ((role = 'admin') or (client_id is not null))
);

-- Leads
create table leads (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id),
  created_at timestamptz not null default now(),
  name text,
  phone text,
  email text,
  postal_code text,
  fields jsonb not null default '{}',                   -- kundenspezifische Felder (gebaeudetyp, eigentum, problem, ...)
  status text not null default 'new'
    check (status in ('new','contacted','appointment','won','lost','invalid')),
  deal_value numeric(12,2),                             -- Auftragswert bei 'won' (für Provision)
  closed_at timestamptz,
  -- Herkunft
  landing_page text,
  campaign text,
  utm_source text, utm_medium text, utm_campaign text, utm_term text, utm_content text,
  gclid text,                                           -- für spätere Offline-Conversion-Importe
  external_id text,                                     -- optional, zur Duplikat-Erkennung
  is_test boolean not null default false,
  follow_up_on date,                                    -- Wiedervorlage: Tag des nächsten Schritts
  follow_up_note text,                                  -- was dann zu tun ist (höchstens 200 Zeichen)
  unique (client_id, external_id)
);
create index on leads (client_id, created_at desc);
create index on leads (client_id, status);

-- Verlauf: Statuswechsel und Notizen
create table lead_events (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  type text not null check (type in ('status_change','note','email_sent','reminder_sent','follow_up')),
  from_status text, to_status text,
  note text,
  actor uuid references profiles(id),                   -- null = System
  created_at timestamptz not null default now()
);
```

### Row Level Security

Hilfsfunktionen `is_admin()` und `current_client_id()` (security definer, lesen aus `profiles`), darauf aufbauend:

- `leads`: `select`/`update` erlaubt, wenn `is_admin()` **oder** `client_id = current_client_id()`. Kein `insert`/`delete` für normale Nutzer (Einlieferung läuft über die API-Route mit Service-Role-Key).
- `lead_events`: lesen/schreiben nur, wenn der zugehörige Lead sichtbar ist.
- `clients`, `api_keys`: nur Admins; Kunden dürfen ihren eigenen `clients`-Eintrag lesen. `api_keys` nie für Kunden lesbar.
- `profiles`: eigener Eintrag lesbar, Admins alle.
- Kunden dürfen an Leads **nur** `status`, `deal_value`, `closed_at` und die Wiedervorlage (`follow_up_on`, `follow_up_note`) ändern (per Trigger oder über Server Actions erzwingen), nicht Kontaktdaten oder Herkunft.

**Pflicht:** Zu den RLS-Regeln gehören Tests (siehe Abschnitt 9), die beweisen, dass Kunde A keine Leads von Kunde B lesen oder ändern kann.

---

## 5. Lead-Einlieferung (API)

`POST /api/leads`

```
Authorization: Bearer <api-key>
Content-Type: application/json

{
  "name": "Max Muster",
  "phone": "0170 1234567",
  "email": "max@example.de",
  "postal_code": "63128",
  "fields": { "gebaeudetyp": "Einfamilienhaus", "eigentum": "Eigentümer", "problem": "Feuchter Keller" },
  "meta": {
    "landing_page": "https://…", "campaign": "abdichtung-keller",
    "utm_source": "google", "utm_medium": "cpc", "utm_campaign": "…", "utm_term": "…",
    "gclid": "…", "external_id": "optional-uuid"
  },
  "website": ""          // Honeypot: muss leer sein
}
```

Ablauf in der Route:

1. Bearer-Schlüssel hashen (SHA-256), in `api_keys` suchen (nicht widerrufen, Kunde aktiv) → `client_id`. Sonst `401`.
2. Mit zod validieren. Pflicht: mindestens `phone` **oder** `email`. Zusatzfelder gegen `field_config` des Kunden prüfen (unbekannte Felder verwerfen). Sonst `422` mit klaren Fehlern.
3. Spamschutz: Honeypot, Rate-Limit pro Schlüssel und IP, Längenlimits, Body-Größe begrenzen. Verdächtige Leads mit `status='invalid'` speichern statt wegzuwerfen, aber keine Mail senden.
4. Duplikate: gleiche `external_id` → bestehenden Lead zurückgeben (idempotent).
5. Lead speichern (Service-Role-Client, nur serverseitig).
6. Benachrichtigungsmail an `notification_emails` senden (Format siehe Abschnitt 7). Schlägt der Mailversand fehl, bleibt der Lead gespeichert; Fehler loggen und Admin per Mail warnen.
7. Antwort `201 { "id": "…" }`.

Test-Leads (Name erkennbar als Test, z. B. "Test") bekommen `is_test=true`, werden im Portal ausgeblendet und lösen keine Kundenmail aus. Admin kann sie ein-/ausblenden.

**Schlüssel:** Format `adv_live_<32 zufällige Bytes base64url>`. Der Klartext wird **nur einmal** beim Erzeugen angezeigt, danach nur der Hash. Widerrufen = `revoked_at` setzen.

**Landingpage-Seite:** Im Ordner `docs/landingpage-snippet/` liegt ein kopierbares Beispiel (`app/api/lead/route.ts` + Formular-Handler), das Formulardaten und UTM/gclid einsammelt und an das Portal weiterleitet. Die Danke-Seite erscheint erst nach erfolgreicher Antwort vom Portal. Schlägt der Aufruf fehl, schickt die Landingpage eine Notfall-Mail an Adovation, damit nie ein Lead verloren geht.

---

## 6. Portal-Oberfläche

Stil: ruhige, hochwertige Software (seit 2026-12-26, Abschnitt 13 „Kundenportal 2.0“): warme Grautöne, helle Navigation, Magenta nur als Signal, dunkler Modus umschaltbar. Mobile zuerst, denn Handwerker schauen am Handy nach. Produktlogo ist LeadWon mit der Zeile „by Adovation“ (`src/components/logo.tsx`). Das offizielle Adovation-Logo liegt unverändert in `public/` und wird nicht nachgebaut.

### Kunden-Ansicht

- **Dashboard** (`/dashboard`, Startseite nach dem Login für Kunden; Admins starten auf `/admin`): wer wartet, drei Zahlen, neueste Leads bzw. letzte Aktivität; alles Weitere aufklappbar (Abschnitt 13 „Ruhigeres Dashboard“).
- **Login:** E-Mail und Passwort oder E-Mail-Magic-Link. Beim ersten Login per Link wird angeboten, ein Passwort festzulegen (überspringbar). Der Link bleibt der Weg bei vergessenem Passwort. Passwort unter „Mein Zugang“ änderbar.
- **Heute zu tun** (`/heute`, vom Dashboard aus und im Menü): überfällige und heute fällige Wiedervorlagen, dann neue Leads. Anrufen, „Erledigt“/„Kontaktiert“ und „Morgen wieder“ direkt in der Zeile.
- **Lead-Liste:** neueste zuerst, Filter nach Status und Zeitraum, Suche nach Name/Telefon/PLZ. Neue Leads deutlich markiert.
- **Lead-Detail:** alle Angaben, Telefonnummer und E-Mail als Tipp-Links (`tel:`, `mailto:`), Statuswechsel mit einem Tipp, Notizen, Verlauf. Bei Status „Auftrag" Auftragswert eintragen.
- **Kleine Kennzahlen oben:** neue Leads, Leads diesen Monat, Anteil kontaktiert, gewonnene Aufträge.

### Admin-Ansicht

- Alle Leads über alle Kunden, filterbar nach Kunde.
- Kunden anlegen und bearbeiten (Name, Empfänger-Mails, Zusatzfelder).
- API-Schlüssel erzeugen und widerrufen.
- Nutzer einladen und einem Kunden zuordnen.
- Kennzahlen je Kunde (Leads, Kontaktquote, Aufträge, Auftragswert).

---

## 7. E-Mails (Resend)

Absender: `leads@adovation.de` (Domain bei Resend verifizieren: SPF, DKIM, DMARC).

**Neuer Lead** – Betreff: `Neuer Lead über das Adovation-System`. Inhalt, in dieser Form (das ist das bestehende Format, die Kunden kennen es):

```
Hallo,

es ist ein neuer Lead über das Adovation-System eingegangen.

Lead-Details:
Name: …
Telefonnummer: …
E-Mail: …
Postleitzahl: …
<weitere Felder des Kunden, z. B. Gebäudetyp, Eigentumsverhältnis, Problem, Auftreten des Problems, Kostenübernahme>

Bitte nehmen Sie zeitnah Kontakt mit dem Interessenten auf.
[Button: Lead im Portal öffnen]

Viele Grüße
Adovation Lead System
```

Felder, die der Lead nicht hat, werden weggelassen. Die Kundenempfänger dürfen nie sehen, wer sonst noch in Kopie ist; interne Kopien an Adovation gehen als **BCC** (Adresse über Umgebungsvariable `ADMIN_BCC_EMAIL`).

**Erinnerungen (Phase 2):**

- Ist der Lead ein Eigentümer: ca. 1 Stunde nach Eingang eine Erinnerung, falls noch `new`.
- 24 Stunden nach Eingang: Nachfrage, ob der Lead kontaktiert wurde, falls noch `new`.
- Umsetzung über Vercel Cron, Ergebnis als `lead_events` (`reminder_sent`) protokollieren.

---

## 8. Sicherheit und Datenschutz

- **DSGVO:** Adovation verarbeitet Leaddaten im Auftrag der Kunden. Das Repo enthält Vorlagen/Hinweise: Auftragsverarbeitungsvertrag je Kunde (Text kommt von Alex, nicht erfinden), Datenschutzhinweis auf der Landingpage, EU-Region für Supabase und Resend, Löschkonzept (siehe unten).
- **Löschkonzept:** Admin kann Leads eines Kunden vollständig löschen. Optional automatische Löschung nach X Monaten (Wert konfigurierbar, Standard noch offen, siehe Abschnitt 11).
- **Secrets** nur in Umgebungsvariablen, nie im Repo, nie im Chat. `.env.local` ist in `.gitignore`. `.env.example` mit leeren Werten wird mitgepflegt.
- **Service-Role-Key** nur in Server-Code (`server-only`-Import), nie in Client-Bundles.
- **Eingaben** immer serverseitig validieren und ausgeben-escapen (auch in E-Mails).
- **Rate-Limiting** auf `/api/leads` und Login.
- **Logs** enthalten keine Kontaktdaten im Klartext.
- Admin-Konten mit Zwei-Faktor-Authentifizierung, sobald Supabase es im gewählten Tarif anbietet.

Umgebungsvariablen (alle in Vercel setzen):

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=      # nur Server
RESEND_API_KEY=                 # nur Server
ADMIN_BCC_EMAIL=
NEXT_PUBLIC_APP_URL=            # z. B. https://portal.adovation.de
CRON_SECRET=                    # schützt Cron-Routen
MAIL_LINK_SECRET=               # signiert die Status-Links in Lead-Mails (Phase 2)
```

---

## 9. Qualität und Tests

- TypeScript strict, ESLint, Prettier.
- **Pflichttests (Vitest):** API-Route (gültiger/ungültiger Schlüssel, Validierung, Duplikat, Honeypot), Hash-Funktion, Mail-Template (fehlende Felder werden ausgelassen).
- **RLS-Tests:** gegen eine lokale Supabase-Instanz (`supabase start`) – Kunde A sieht und ändert keine Leads von Kunde B, `api_keys` ist für Kunden unlesbar, Admin sieht alles.
- Ein Testlauf (`npm test`) muss vor jedem Deploy grün sein; GitHub Action führt Lint, Typecheck und Tests aus.
- Seed-Skript mit zwei Fake-Kunden und Beispiel-Leads für die lokale Entwicklung.

---

## 10. Umsetzungsplan

Arbeite in dieser Reihenfolge. Nach jeder Phase lauffähigen Stand liefern, kurz zusammenfassen, was fertig ist, und auf Rückmeldung warten, bevor die nächste Phase beginnt.

**Phase 0 – Grundlage** ✅ (Stand siehe Abschnitt 13)

1. Next.js-Projekt (TypeScript, Tailwind, App Router) anlegen, ESLint/Prettier, `.env.example`, README mit Setup.
2. Supabase-Projekt anbinden (lokal per Supabase CLI), Migrationen für alle Tabellen aus Abschnitt 4, RLS-Policies, Seed-Skript.
3. RLS-Tests schreiben und grün bekommen.

**Phase 1 – MVP (Ziel: Pilotkunde produktiv)** ✅ bis auf 10 (Stand siehe Abschnitt 13)

4. Auth: Magic-Link-Login, `profiles`, Middleware, Rollen-Weiche (Admin / Kunde).
5. `POST /api/leads` komplett nach Abschnitt 5, mit Tests.
6. Benachrichtigungsmail über Resend im Format aus Abschnitt 7.
7. Kunden-Ansicht: Lead-Liste, Detail, Statuswechsel, Notizen, Verlauf.
8. Admin-Ansicht: Kunden anlegen, Zusatzfelder, API-Schlüssel erzeugen/widerrufen, Nutzer einladen.
9. Landingpage-Snippet in `docs/landingpage-snippet/` und eine Anleitung „Neuen Kunden anbinden" in `docs/onboarding-neuer-kunde.md`.
10. Deployment auf Vercel (Domain `portal.adovation.de`), Produktions-Umgebungsvariablen dokumentieren, Testlead von der echten Landingpage durchspielen.

**Phase 2 – Komfort** (Stand siehe Abschnitt 13)

11. Erinnerungsmails (Eigentümer nach 1 h, allgemein nach 24 h) per Vercel Cron.
12. Statuswechsel direkt aus der Benachrichtigungsmail (signierte Einmal-Links, z. B. „Kontaktiert", „Termin", „Kein Interesse").
13. Kennzahlen-Dashboard je Kunde und für Admins.
14. CSV-Export.

**Phase 3 – Auswertung und Rückkanal**

15. Auswertung nach Kampagne/Suchbegriff: Leads, Kontaktquote, Aufträge, Auftragswert.
16. Export der gewonnenen Leads mit `gclid` und Auftragswert als Datei für den Offline-Conversion-Import in Google Ads.
17. Optionaler Perspective-Webhook-Eingang (`/api/leads/perspective`), falls bestehende Funnels angebunden werden sollen.

---

## 11. Offene Entscheidungen (nicht raten – bei Bedarf nachfragen)

1. **Aufbewahrungsfrist** für Leads (Monate) und ob automatisch gelöscht wird.
2. **Provisionsmodell:** Soll das Portal Provisionen berechnen oder nur den Auftragswert festhalten? (Vorerst nur festhalten.)
3. **Wer pflegt den Status?** Annahme: die Kunden. Falls das nicht klappt, kann Adovation per Telefon nachfassen und Status selbst setzen.
4. **Domain:** `portal.adovation.de` ist entschieden (Alex, 2026-12-18), seit 2026-12-18 live (CNAME `portal` bei IONOS, `NEXT_PUBLIC_APP_URL` und Supabase-Site-URL umgestellt, siehe `docs/produktion.md`). `adovation-kundenportal.vercel.app` bleibt als Ausweichadresse.
5. **Tarife:** Vercel Hobby ist für geschäftliche Nutzung nicht erlaubt, produktiv ist Vercel Pro nötig. Supabase Free pausiert inaktive Projekte, produktiv ist Supabase Pro nötig. Beides muss Alex vor dem Livegang buchen. **Entschieden 2026-12-15:** Während der privaten Testphase (keine Kunden, keine echten Leads) laufen Free bzw. Hobby; Wechsel auf Pro vor dem ersten echten Kunden.

---

## 12. Arbeitsweise für Claude Code

- Beginne mit Phase 0. Plane kurz, was du anlegst, dann arbeite es ab.
- Frag **nie** nach Passwörtern oder API-Schlüsseln im Chat. Zugangsdaten setzt Alex selbst in `.env.local` bzw. in Vercel. Wenn etwas fehlt, nenne die Variable und wo sie herkommt.
- Keine Änderungen an Produktionsdaten, Produktions-Umgebungsvariablen oder DNS ohne ausdrückliche Zustimmung.
- Kleine, nachvollziehbare Commits mit englischen Nachrichten (`feat:`, `fix:`, `chore:`).
- Entscheidungen, die diese Datei nicht abdeckt und die schwer rückgängig zu machen sind (Datenmodell, Auth, Kosten), vorher kurz vorschlagen statt einfach umsetzen.
- Halte dieses Dokument aktuell: Wenn sich Architektur oder Datenmodell ändern, `CLAUDE.md` im selben Commit anpassen.
- Fertig heißt: läuft lokal, Tests grün, Lint und Typecheck sauber, kurze Notiz in der README.

---

## 13. Umsetzungsstand und Entscheidungen

### Phase 0 (erledigt)

**Projektstruktur**

```
src/app/                    Next.js App Router (Platzhalter-Startseite)
src/lib/env.ts              zod-Validierung der Umgebungsvariablen
src/lib/supabase/server.ts  Supabase-Client als eingeloggter Nutzer (RLS greift)
src/lib/supabase/browser.ts Supabase-Client für Client Components (nur Anon-Key)
src/lib/supabase/admin.ts   Service-Role-Client (server-only, umgeht RLS)
supabase/config.jsonc       Lokale Supabase-Konfiguration (CLI)
supabase/migrations/        Schema + RLS
supabase/seed.sql           Fake-Daten für lokal
supabase/tests/             RLS-Tests (Vitest, direkt gegen Postgres)
scripts/db/supabase-shim.sql  Nur für RLS-Tests ohne Docker (siehe README)
.github/workflows/ci.yml    Lint, Format, Typecheck, Tests (mit lokaler Supabase), Build
```

**Ergänzungen am Datenmodell gegenüber Abschnitt 4** (alle rückgängig machbar, keine neuen Spalten):

- Check-Constraints: `clients.slug` nur `a-z0-9` mit Bindestrichen, `field_config` muss ein JSON-Array sein, `leads.fields` ein JSON-Objekt, `deal_value >= 0`.
- Zusätzliche Indizes auf Fremdschlüssel (`api_keys.client_id`, `profiles.client_id`, `lead_events(lead_id, created_at)`, `lead_events.actor`).
- `lead_events.actor` mit `on delete set null`, damit das Löschen eines Nutzers den Verlauf nicht blockiert.
- `field_config`-Format (Vorschlag, wird in Phase 1 mit zod festgezurrt): `[{ "key": "gebaeudetyp", "label": "Gebäudetyp", "type": "text" | "number", "required": false }]`.

**RLS-Details** (`supabase/migrations/20261215000200_rls_policies.sql`):

- `is_admin()` / `current_client_id()` als `security definer` mit leerem `search_path`; nur für `authenticated`/`service_role` ausführbar.
- `anon` hat auf keine Tabelle Rechte.
- Leads: Admin darf auch löschen (Löschkonzept). Einfügen nur per Service Role.
- Kunden-Einschränkung auf `status`, `deal_value`, `closed_at` per Trigger `leads_enforce_client_update` (Fehlercode `42501`).
- `lead_events`: Nutzer dürfen nur `note` anlegen (`status_change` nur über `set_lead_status()`, seit 2026-12-18), nur im eigenen Namen (`actor = auth.uid()`), nur für sichtbare Leads. Kein Update, Löschen nur durch Admins. `email_sent`/`reminder_sent` schreibt das System per Service Role.
- `profiles`: Nutzer können ihre Rolle oder Kundenzuordnung nicht selbst ändern; Anlegen/Ändern nur durch Admins.
- Selbstregistrierung ist in `supabase/config.jsonc` abgeschaltet (`enable_signup: false`); Nutzer kommen nur per Einladung. In der Produktion muss das im Supabase-Dashboard genauso eingestellt werden.

**Branding:** Logo `public/adovation-logo.png` (transparent, 1063×226), Favicon `src/app/favicon.ico` und `src/app/apple-icon.png`, alle unverändert von www.adovation.de übernommen. (Seit 2026-12-22 zeigt das Portal das LeadWon-Logo, siehe „Oberfläche als Software“.)

### Phase 1 (erledigt bis auf Deployment)

**Struktur**

```
src/proxy.ts                         Session-Refresh, Weiterleitung nicht Angemeldeter auf /login
src/app/login, src/app/auth/*        Login (Passwort oder Magic Link), /auth/confirm (token_hash), Abmelden
src/app/(portal)/konto               „Mein Zugang“: Passwort festlegen/ändern, Willkommensschritt nach erstem Link-Login
src/app/(portal)/leads               Lead-Liste, Detail, Server Actions (Status, Notizen, Admin: Test/Löschen)
src/app/(portal)/admin               Kunden, Zusatzfelder, API-Schlüssel, Zugänge, Leads eines Kunden bzw. ganzen Kunden löschen
src/app/api/leads/route.ts           Lead-Einlieferung
src/lib/leads/ingest.ts              Logik der Einlieferung, I/O über injizierte deps (testbar)
src/lib/leads/ingest-deps.ts         Produktions-Verdrahtung (Supabase Service Role + Resend)
src/lib/mail/                        Mail-Template, Resend-Versand, HTML-Escaping
src/lib/field-config.ts              Format und Prüfung der Zusatzfelder
src/lib/database.types.ts            DB-Typen (von Hand, Format wie supabase gen types)
supabase/templates/                  Auth-Mails (Magic Link, Einladung) auf Deutsch
e2e/                                 Playwright-Tests (laufen in der CI gegen lokale Supabase)
docs/                                Landingpage-Snippet, Onboarding, Produktion
```

**Entscheidungen**

- Migration `20261215000300_portal_functions.sql`: Tabelle `rate_limits` + `hit_rate_limit()` (Rate-Limit in Postgres, damit es auf Vercel über alle Instanzen gilt; nur Service Role), `set_lead_status()` (Status + Verlauf atomar, security invoker, RLS greift), `lead_stats()` (Kennzahlen, security invoker, ohne Test-Leads), neue Spalte `api_keys.last_used_at`.
- `api_keys.key_prefix` speichert `adv_live_` plus die ersten 8 Zufallszeichen (die ersten 8 Zeichen allein wären bei allen Schlüsseln gleich).
- Login-Links nutzen `token_hash` statt PKCE, damit sie auch funktionieren, wenn die Mail in einer anderen App geöffnet wird als der, in der der Link angefordert wurde. Unbekannte Adressen bekommen dieselbe Antwort wie bekannte. Rate-Limit: 10 Anfragen pro IP und 5 pro Adresse in 15 Minuten.
- Lead-API: Duplikat (gleiche `external_id`) antwortet `200 { id, duplicate: true }`. Die Landingpage gibt die Besucher-IP im Header `X-Lead-Client-IP` weiter (für das Rate-Limit pro Besucher; die IP wird nur gehasht und nicht gespeichert). Weitere Antworten: `401`, `413` (> 32 KB), `415`, `422`, `429`.
- Spam-Erkennung: Honeypot gefüllt, Link im Namen oder mehrere Links in Zusatzfeldern → `status = 'invalid'`, keine Mail. Test-Lead: Name beginnt mit „Test“ (z. B. „Test“, „test lead“, „TEST-123“).
- Statusnamen im Portal: Neu, Kontaktiert, Termin, Auftrag, Kein Auftrag, Ungültig. Standardfilter der Liste: offene Leads (ohne „Kein Auftrag“ und „Ungültig“).
- `closed_at` wird bei Auftrag/Kein Auftrag automatisch gesetzt und beim Wiederöffnen geleert; `deal_value` nur bei Auftrag.
- Kunden sehen Zusatzfelder in der Reihenfolge der `field_config`. Unbekannte Felder werden schon bei der Einlieferung verworfen.
- `cacheComponents` ist aktiv (Next-Standard). Alle Portal-Seiten hängen vom Nutzer ab, daher `export const instant = false` in `(portal)/layout.tsx`, `login/page.tsx` und `page.tsx`.
- Duplikate (gleiche `external_id`) werden vor dem Rate-Limit pro Besucher erkannt, damit Wiederholungen der Landingpage nie mit `429` abgewiesen werden. Ein nicht-textueller Honeypot-Wert gilt als Spam, nicht als Validierungsfehler.
- Das Rate-Limit (Postgres) schlägt beim Login offen fehl: Ist es nicht erreichbar, wird der Fehler geloggt und die Anfrage durchgelassen (Supabase Auth begrenzt zusätzlich).
- Zahlen werden deutsch gelesen (`parseDecimal`): „12.500“ = 12500, „12.500,50“ und „12500.50“ = 12500,5. Gilt für den Auftragswert und Zahlen-Zusatzfelder.
- Suche nach Telefonnummern ignoriert Leer- und Trennzeichen in der gespeicherten Nummer.
- Optionale Variable `MAIL_FROM` (Standard `Adovation Lead System <leads@adovation.de>`).

### Oberfläche überarbeitet (2026-12-15)

- Ziel: verständlich für Handwerker und Admins, keine Fachbegriffe ohne Erklärung. Hellgrauer Hintergrund, weiße Karten (`src/components/ui.tsx`: `Card`, `BackLink`, Button- und Input-Klassen), aktive Navigation (`src/components/nav-links.tsx`).
- Begriffe im Portal: „Kürzel“ → „Interne Kennung“ (unter „Erweitert“), „Zusatzfelder“ → „Formularfelder“ mit „Technischer Name“ (wird aus der Bezeichnung erzeugt), „API-Schlüssel“ → „Verbindung zur Landingpage“, „Widerrufen“ → „Sperren“, „Admins“ → „Team Adovation“. Datenmodell und Aktionen unverändert.
- Lead-Liste: Filter wirken sofort (Status als Chips, Zeitraum/Kunde/Test-Leads ohne „Filtern“-Knopf, Suche nach kurzer Tipp-Pause). URL-Aufbau in `src/lib/leads/filter-href.ts`, Komponente `src/app/(portal)/leads/lead-filters.tsx`.
- Lead-Detail: Herkunft zeigt Kunden nur Landingpage, Kampagne und Suchbegriff; UTM-Details und GCLID nur Admins.
- Vorher/Nachher-Screenshots: `docs/screenshots/ui-ueberarbeitung/`.

### Login mit Passwort (2026-12-17)

- Zusätzlich zum Magic Link: Anmeldung mit E-Mail und Passwort (`signInWithPassword`, Server Action). Keine Schemaänderung.
- Supabase verrät der App nicht, ob ein Nutzer ein Passwort hat. Das Portal setzt deshalb in den `user_metadata` `password_set: true` (beim Speichern) bzw. `password_prompt_skipped: true` („Später festlegen“). Diese Werte steuern nur die Oberfläche, keine Rechte.
- `/auth/confirm` leitet nach einem Link-Login auf `/konto?willkommen=1`, solange keiner der beiden Werte gesetzt ist; sonst wie bisher auf `/`.
- Passwortregeln (`src/lib/password.ts`): mindestens 10 Zeichen, höchstens 72 Byte (bcrypt), keine trivialen/sehr häufigen Passwörter, nicht aus dem Namen der E-Mail-Adresse gebaut. Keine Pflicht zu Sonderzeichen, damit es auf dem Handy einfach bleibt.
- Passwort ändern braucht nur eine gültige Sitzung, nicht das alte Passwort (wer es vergessen hat, meldet sich per Link an und setzt ein neues).
- Rate-Limit Passwort-Login: 20 Versuche pro IP und 8 pro Adresse in 15 Minuten (eigene Zähler, getrennt vom Magic Link). Falsches Passwort, unbekannte Adresse und Konto ohne Passwort bekommen dieselbe Meldung.
- Login-Seite (2026-12-18): Standard ist die Anmeldung per Link, Passwort-Login hinter „Schon einmal angemeldet?“. Darunter immer eine kurze Schritt-für-Schritt-Anleitung (`src/app/login/login-guide.tsx`), die nach dem Versand den nächsten Schritt hervorhebt. Texte dort müssen zu Betreff und Knopf der Login-Mail passen.
- Lokal `minimum_password_length = 10` in `supabase/config.jsonc`. In der Produktion reicht die Standard-Einstellung (E-Mail-Anbieter an), weil die App die Regeln selbst prüft; optional dieselbe Mindestlänge im Dashboard setzen.

- Kunden löschen (Admin, Kundenseite unten, Bestätigung mit der internen Kennung): entfernt erst die Zugänge der Kunden-Mitarbeiter (Auth-Admin-API, Profile per Cascade; Admins werden nur vom Kunden gelöst), dann alle Leads mit Verlauf, dann den Kunden (API-Schlüssel per Cascade). Bricht ein Schritt ab, bleibt der Kunde bestehen und kann erneut gelöscht werden. Ablauf in `src/lib/admin/delete-client.ts`, keine Schemaänderung.

**Offen:** Schritt 10 (Deployment) braucht Alex' Konten und Entscheidungen, Anleitung in `docs/produktion.md`. Datenbank-Typen sind von Hand geschrieben, bei Gelegenheit mit `npx supabase gen types typescript --local` ersetzen.

### Phase 2 (in Arbeit)

**Struktur**

```
src/app/(portal)/reports            Auswertung: Kennzahlen im Zeitraum, Leads pro Monat, Admin: je Kunde
src/app/(portal)/leads/export       CSV-Export mit den Filtern der Lead-Liste
src/app/l/[token]                   Bestätigungsseite für Status-Links aus Mails (ohne Login)
src/app/api/cron/reminders          Erinnerungsmails, Aufruf mit Bearer CRON_SECRET
src/lib/reports/                    Zeiträume (Berliner Zeit), Abfragen, Formatierung
src/lib/mail/action-links.ts        Signierte Status-Links (HMAC-SHA256)
src/lib/leads/reminders.ts          Regeln und Mail-Text der Erinnerungen
src/lib/leads/reminder-job.ts       Ablauf eines Erinnerungslaufs (I/O über deps, testbar)
```

**Entscheidungen**

- Migration `20261216000100_phase2_reports.sql`: `lead_report(client, from, to)` und `lead_monthly(client, months)` (security invoker, ohne Test-Leads); `set_lead_status` hat einen optionalen vierten Parameter `p_note`, der im Verlauf erscheint; Index für offene Leads nach Alter.
- Status-Links: „Kontaktiert“, „Termin vereinbart“, „Kein Interesse“ (= Kein Auftrag). Der Link enthält Lead, Zielstatus und den Status beim Versand, signiert mit `MAIL_LINK_SECRET`, 30 Tage gültig. Er wirkt nur, solange der Lead noch den alten Status hat, also höchstens einmal. Das Öffnen ändert nichts; erst der Tipp auf „Ja“ (POST), weil Mail-Scanner Links automatisch öffnen. Im Verlauf steht „Per Link aus der E-Mail“, Akteur System. Ohne `MAIL_LINK_SECRET` gehen Mails ohne diese Links raus.
- Erinnerungen: Eigentümer (ein Feld mit „eigentum“ im Schlüssel oder Label, Wert beginnt mit „Eigentümer“) nach 1 h, alle Leads nach 24 h, jeweils nur solange Status „Neu“ und höchstens einmal; Leads älter als 72 h bekommen keine Erinnerung mehr. Protokoll als `reminder_sent` mit festem Text, der die Art kennzeichnet. Scheduler siehe `docs/produktion.md` (Hobby erlaubt nur tägliche Crons).
- Auswertung „Erste Reaktion“: Zeit vom Eingang bis zum ersten Statuswechsel weg von „Neu“, Durchschnitt.
- Mailversand (2026-12-18): Resend Free-Tarif, Domain `adovation.de` in Region EU (eu-west-1), ohne Öffnungs-/Klick-Tracking. `sendMail` wiederholt `429` und `5xx` bis zu dreimal (Idempotency-Key verhindert Doppelversand). Admin-Startseite zeigt unter „E-Mail-Versand“, ob Resend eingerichtet ist, mit „Testmail an mich senden“ (5 pro Stunde). Supabase-Auth-Mails gehen über Resend-SMTP mit eigenem Schlüssel, Einrichtung in `docs/produktion.md`.
- CSV: Semikolon, UTF-8 mit BOM, Dezimalkomma (Excel auf Deutsch). Werte, die mit `= + - @` beginnen, bekommen ein `'` davor (Schutz vor Formeln). Höchstens 5000 Zeilen.

### Sicherheitsprüfung (2026-12-18)

- Migration `20261218000100_security_hardening.sql`: Tabelle `protected_accounts` (E-Mail, ohne API-Zugriff, auch nicht für die Service Role) mit dem Inhaber-Zugang. Trigger auf `profiles` (nicht löschen, Rolle bleibt `admin`) und auf `auth.users` (nicht löschen, sperren, soft-löschen oder E-Mail ändern) gelten für jede Datenbankrolle, also auch für `auth.admin.deleteUser()`. Aufheben nur per SQL als `postgres` (Zeile in `protected_accounts` löschen). Die App fragt `is_protected_account()` (nur Service Role) ab, blendet „Zugang entfernen“ aus und weist es serverseitig ab; schlägt die Abfrage fehl, gilt der Zugang als geschützt.
- `lead_events` vom Typ `status_change` können Nutzer nicht mehr selbst schreiben, nur `set_lead_status()` (markiert die Zeile per transaktionslokaler Einstellung `portal.status_change_lead`).
- Sicherheits-Header in `next.config.ts` (CSP ohne Fremd-Origins, `frame-ancestors 'none'`, `X-Frame-Options`, `nosniff`, Referrer-/Permissions-Policy, HSTS, kein `X-Powered-By`). Lädt eine Seite künftig etwas von einer anderen Domain, muss die CSP ergänzt werden.

### Page-Performance (2026-12-19)

Seit 2026-12-26 in „Kampagnen“ und „Website“ aufgeteilt (siehe unten); Zählweise und Datenschutz gelten weiter.

Ersatz für die Funnel-Statistiken aus Perspective. Anleitung zum Anbinden, Zählweise und Endpunkt: `docs/page-performance.md`.

**Struktur**

```
public/t.js                                   Tracking-Snippet (< 2 KB, keine Cookies), Test in src/lib/tracking/snippet.test.ts
src/app/api/track/route.ts                    Event-Eingang (POST) und CORS-Preflight (OPTIONS)
src/lib/tracking/track.ts                     Logik des Endpunkts, I/O über deps (testbar); track-deps.ts = Produktion
src/lib/tracking/performance.ts               KPIs, Funnel, Verlauf, Aufschlüsselung aus den Zeilen von page_performance()
src/lib/tracking/range.ts, sites.ts           Zeiträume (Berliner Tage, Vorzeitraum), site_id/Domains/Snippet
src/components/page-performance/              Reiter-Inhalt (für Admin und Kunde gleich), Diagramme
src/lib/tracking/steps.ts                     Schritt-Analyse: Reihenfolge, Absprung, Engpass, Zeit, Vergleich nach Gruppen
src/lib/tracking/overview.ts                  Zustand je Seite für die Admin-Übersicht (läuft / keine Domain / still)
src/app/(portal)/admin/sites-overview.tsx     „Angebundene Seiten“ auf der Admin-Startseite (letzte 7 Tage)
```

**Entscheidungen**

- Migration `20261219000100_page_performance.sql`: `tracking_sites` (pro Kunde beliebig viele Seiten: öffentliche `site_id`, `label`, `domains`), `page_events` (nur Service Role schreibt; `client_id` setzt ein Trigger aus der Seite), `tracking_salts` + `tracking_daily_salt()` (nur Service Role), `page_stage()` und `page_performance(client, from, to, site)` (security invoker, RLS greift).
- RLS: Seiten und Events lesen Admins und die Nutzer des eigenen Kunden; Seiten anlegen/ändern/löschen nur Admins; Events löschen nur Admins (bzw. per Cascade beim Löschen der Seite oder des Kunden).
- Keine Cookies, keine IP: Besucher-Hash `sha256(IP + UA + Tagessalz + site_id)`, Salz pro Berliner Tag, das vom Vortag wird gelöscht. Besucher = eindeutige Besucher pro Tag. Referrer nur als Domain, Pfad ohne Query.
- Events nur von hinterlegten Domains (Origin-Prüfung + CORS); ohne Domain wird nichts gezählt. `www.` gilt als dieselbe Domain, sonst exakter Hostname. Bot-Filter per User-Agent, Rate-Limit 60 Events pro Besucher in 10 Minuten (`hit_rate_limit`).
- Ein Besuch zählt für jede Funnel-Stufe bis zur weitesten (Landingpage → Formularseite → abgeschickt → Terminseite → gebucht). Quelle/Gerät/Variante vom ersten Event des Besuchs. Ohne Buchungs-Schritte blendet der Reiter die Termin-Stufen aus.
- `/t.js` ist vom Login-Proxy ausgenommen und wird mit `Cross-Origin-Resource-Policy: cross-origin` und 1 h Cache ausgeliefert.
- Die „Auswertung“ (`clients.show_reports`, Standard an) ist nur in der App gesperrt (Menü + Weiterleitung), weil sie auf den ohnehin sichtbaren Leads beruht.
- Schritt-Analyse (`page_funnel_steps()`): jeder `step_view`-Schritt (bei Besuchen ohne `step_view` die Pfade) plus „Formular abgeschickt“ und „Termin gebucht“, geordnet nach der durchschnittlichen Position im Besuch. Absprung = Besuche, für die der Schritt der letzte war. Größter Engpass = höchste Absprungrate nach dem ersten Schritt (mind. 10 Besuche). Zeit = Ø bis zum nächsten Schritt, Lücken über 30 Min. zählen nicht. Schritte unter 1 % der Besuche werden ausgeblendet.
- Zeiträume (`src/lib/tracking/range.ts`): Heute, Gestern, 7/30/90 Tage, eigener Zeitraum (Berliner Tage). „Heute“ vergleicht mit gestern bis zur gleichen Uhrzeit (`previous.cutoff`), sonst mit dem gleich langen Zeitraum davor.
- Admin-Startseite „Angebundene Seiten“ (`page_site_summary()`): Besucher und Conversion der letzten 7 Tage mit Trend, Warnung bei fehlender Domain, ohne Besuche oder wenn seit 72 Stunden nichts mehr ankam.
- Offen: Aufbewahrungsfrist der Besuchsdaten (wie bei Leads, Abschnitt 11).

### Oberfläche als Software (2026-12-22)

In Aussehen, Rahmen und Farbregeln durch „Kundenportal 2.0“ ersetzt; Produktname und Logo gelten weiter.

Ziel von Alex: Das Portal soll wie ein eigenständiges, hochwertiges Softwareprodukt wirken, dabei leicht verständlich bleiben. Keine neuen Funktionen, keine Schemaänderung.

- **Rahmen** (`src/app/(portal)/layout.tsx`): am Computer dunkle Seitenleiste mit Zahl der neuen Leads, am Handy dunkler Kopf mit Konto-Menü (`account-menu.tsx`) und Tab-Leiste unten. Seiten ohne Login nutzen `src/components/public-shell.tsx`.
- **Farben** als Tokens in `src/app/globals.css`, hell und dunkel. Akzent ist das Magenta von adovation.de (`#e6007e`). `panel-*` bleibt in beiden Ansichten dunkel. Magenta heißt: wichtigste Aktion, neuer Lead oder Datenreihe; Fehler sind rot (`bad`).
- **Dunkler Modus:** Umschalter im Konto-Bereich, gespeichert pro Gerät in `localStorage` (`src/lib/theme.ts`, Inline-Script vor dem ersten Zeichnen). Standard ist hell.
- **Dunkles Panel** (`pipeline-hero.tsx`) auf Kunden, Leads und Auswertung: eine Kernaussage und der Weg vom Lead zum Auftrag als Balken. Auf der Leads-Seite am Handy nur die Aussage, damit die Liste sofort sichtbar ist.
- **Diagramme:** `trend-chart.tsx` (Verlauf mit Fadenkreuz, Maus, Finger, Pfeiltasten) und `reports/monthly-chart.tsx`; Zahlen immer zusätzlich als Tabelle.
- **Produktname** ist seit 2026-12-22 **LeadWon** (Entscheidung von Alex), klein darunter „by Adovation“. Name in `src/lib/brand.ts`, gezeichnetes Logo in `src/components/logo.tsx` (W, dessen zweite Hälfte ein steigender Haken in Magenta ist), dieselbe Form in `src/app/favicon.ico` und `apple-icon.png`. Login- und Einladungsmail nennen LeadWon; Lead-Mails und Absenderadressen bleiben unverändert (Abschnitt 7). Markenregister noch nicht geprüft.
- Next hält die vorige Seite versteckt im DOM. In E2E-Tests deshalb nach Rolle suchen (`getByRole`), nicht nur nach Text.

### „Heute zu tun“ mit Wiedervorlage (2026-12-22)

- Migration `20261222004500_follow_ups.sql`: `leads.follow_up_on` (Berliner Kalendertag, keine Uhrzeit) und `follow_up_note`, höchstens eine offene Wiedervorlage pro Lead. Setzen, Verschieben und Entfernen nur über `set_lead_follow_up()` (security invoker), das den Verlaufseintrag `follow_up` schreibt; Nutzer können diesen Typ nicht selbst anlegen.
- Der Trigger `leads_settle_follow_up` räumt auf, egal wie der Status geändert wird (Portal, Mail-Link): Ein Statuswechsel erledigt eine fällige Wiedervorlage, „Auftrag“, „Kein Auftrag“ und „Ungültig“ jede. Abgeschlossene Leads können keine bekommen.
- Seite `/heute` (Abfragen in `src/lib/leads/today.ts`, Regeln in `src/lib/leads/follow-up.ts`): überfällig, heute dran, neue Leads ohne Wiedervorlage (neueste zuerst), eingeklappt „Später dran“. Neue Leads mit späterer Wiedervorlage erscheinen erst an dem Tag. Test-Leads zählen nicht.
- Startseite bleibt das Dashboard. Fällige Wiedervorlagen stehen dort im „Handlungsbedarf“ ganz oben (`attentionReason()`: ein geplanter Tag entscheidet allein, vorher erscheint der Lead nicht), der Link „Heute zu tun“ führt zur ganzen Liste. In der Tab-Leiste am Handy ist kein Platz, dort steht `/heute` unter „Mehr“. Admins sehen alle Kunden.

### Pipeline-Board (2026-12-22)

Zweite Ansicht der Leads unter `/leads/board`, Umschalter „Liste | Board“ (`leads/view-switch.tsx`). Suche, Zeitraum, Kunde und Test-Leads gelten in beiden Ansichten. Keine Migration.

- Spalten Neu, Kontaktiert, Termin, Auftrag (mit Summe der Auftragswerte). „Kein Auftrag“ und „Ungültig“ haben keine Spalte, sondern beim Ziehen Ablageflächen am unteren Rand und sonst Links in die gefilterte Liste.
- Höchstens 50 Karten je Spalte (`COLUMN_LIMIT`), Anzahl und Summe zählen immer alle Leads.
- Ziehen mit `@dnd-kit/core` (Maus und Finger: am Handy Karte kurz halten). Ohne Ziehen, auch für Tastatur und Screenreader: Auswahlfeld „verschieben“ auf jeder Karte.
- Karten springen sofort um (`useOptimistic`, reine Logik in `src/lib/leads/board.ts`), danach 8 Sekunden „Rückgängig“ (erzeugt einen weiteren Eintrag im Verlauf).
- Ziehen auf „Auftrag“ fragt nach dem Auftragswert (darf leer bleiben). Wegziehen von „Auftrag“ löscht den Wert und wird deshalb vorher bestätigt, ohne „Rückgängig“.
- `board/actions.ts` verschiebt nur, wenn der Lead noch den Status hat, den der Nutzer sah; sonst Hinweis und frisches Board.
- „Rückgängig“ holt eine Wiedervorlage nicht zurück, die durch den Statuswechsel erledigt wurde.

### Rundgang (2026-12-22)

Geführtes Tutorial für neue Zugänge: Hervorhebung mit Pfeil, „Weiter“, „Zurück“, „Überspringen“. Keine Migration, keine neue Abhängigkeit.

- Schritte und Texte in `src/lib/tour/steps.ts` (getrennt für Admin und Kunde, nur Bereiche, die im Menü des Nutzers stehen). Position von Sprechblase und Ausschnitt in `position.ts` (reine Logik, getestet), Anzeige in `src/components/tour/tour.tsx` (modaler `<dialog>`, liegt im Portal-Layout und überlebt Seitenwechsel).
- Seit Kundenportal 2.0: Handlungsbedarf, Zahlen und Suche sind eigene Schritte; der letzte Schritt zeigt das Konto-Menü, in dem der Rundgang neu startet.
- **Bewegung (seit 2026-12-27):** `src/components/tour/stage.ts` bewegt Ausschnitt, Sprechblase und Pfeil in jedem Bild direkt (Federn aus `src/lib/tour/motion.ts`), nicht über CSS-Übergänge, die bei wandernden Zielen immer neu anfangen. Die Sprechblase wird vorher mit dem neuen Text gemessen. Die Seite scrollt der Browser selbst (`scrollBy` mit `smooth`, höchstens viermal je Ziel): Safari am iPhone meldet `scrollY` verspätet und gerundet, eigenes Scrollen pro Bild kam dort nie zur Ruhe und ruckelte. In Ruhe wird nichts geschrieben. Der `<dialog>` hat den View-Transition-Namen `tour` (globals.css), sonst blitzen Kopfzeile und Tab-Leiste bei jedem Seitenwechsel durch die Abdunklung.
- **Wechsel des Bereichs:** Liegt der nächste Schritt auf einer anderen Seite, hält der Rundgang erst am Menüpunkt (`planHop()` in `src/lib/tour/hop.ts`): „Dashboard › Leads“, ein Zeiger tippt darauf, erst dann wechselt die Seite. Am Handy geht es bei Einträgen ohne eigenen Tab über „Mehr“: Nach dem Tipp darauf öffnet sich das Menü, und der Zeiger tippt auf den Eintrag darin (`Hop.inSheet`; der Rundgang zeigt `MoreMenu` in seinem eigenen Fenster, weil das echte Menü über ihm läge). Der Tab ist dann auch als aktiv markiert. Gilt auch für „Zurück“. Ein Tipp auf den hervorgehobenen Punkt kürzt das Warten ab.
- Hervorgehoben wird das sichtbare Element mit `data-tour="…"`. Wer so ein Element entfernt oder umbaut, muss den Schritt anpassen; `e2e/password.spec.ts` läuft den ganzen Kunden-Rundgang ab. Fehlt ein Ziel, erscheint der Schritt nach 6 Sekunden ohne Hervorhebung.
- Startet von selbst auf der Startseite (`/dashboard`, Admins `/admin`), solange `tour_seen` in den `user_metadata` fehlt, also einmal pro Zugang und erst nach der Passwort-Frage. Gesetzt wird der Wert bei „Fertig“ oder „Überspringen“. Er steuert nur die Oberfläche, keine Rechte.
- Erneut starten: „Rundgang starten“ im Konto-Menü der Seitenleiste, am Handy unter „Mehr“.
- `/leads/beispiel` zeigt einen erfundenen Lead ohne Funktion (`inert`), damit der Rundgang auch ohne echte Leads erklärt, wie man einen Lead bearbeitet.
- E2E: Nach dem ersten Login liegt der Rundgang über der Seite, `login()` in `e2e/helpers.ts` überspringt ihn.

### Kundenportal 2.0 (2026-12-26)

Komplettes Redesign mit Dashboard als Startseite. Keine Migration, keine neue Abhängigkeit, APIs, Auth und RLS unverändert.

**Struktur**

```
src/app/globals.css                  Farb-, Schatten- und Bewegungs-Tokens, Dialog/Popover/Sheet, View Transitions
src/app/(portal)/dashboard           Startseite; jede Karte lädt für sich (Suspense)
src/lib/dashboard/                   Zeiträume, Kennzahlen, Handlungsbedarf, Zusammenfassung (reine Logik, getestet), Abfragen
src/components/shell/                Seitenleiste, Tab-Leiste, Konto-Menü, Befehlspalette, Brotkrumen-Kopf
src/lib/nav.ts                       Menü an einer Stelle, für Seitenleiste, Tab-Leiste, Palette und Rundgang
src/app/(portal)/search/route.ts     Lead-Suche der Palette (als eingeloggter Nutzer, RLS greift)
src/components/{modal,popover,toast,glider,pending,range-picker,line-chart,sparkline,animated-value}.tsx  Bausteine
src/lib/next-path.ts                 Ziel nach dem Login (`?next=`), nur eigene Pfade
```

**Regeln**

- Magenta (`accent`) ist ein Signal: aktiver Menüpunkt, neuer Lead, Datenreihe, der eine Knopf, der wartet (`signalButton`). Normale Hauptknöpfe sind dunkel (`primaryButton`). Dunkle Flächen (`panel`) nur für Tooltips und Toasts.
- Ebenen: Canvas (Navigation) → Hintergrundblatt → `surface` → schwebend (`shadow-pop`). Kachelgruppen mit `tileGrid`, nicht jede Zahl als eigene Karte.
- Bewegung nur über die Tokens (`--t-*`, `--ease-*`), nur `transform`/`opacity`, `prefers-reduced-motion` schaltet alles ab. Kennzahlen laufen nur beim ersten Laden ein (`data-entered`), danach zählen sie vom alten zum neuen Wert.
- Filter und Zeiträume navigieren über `usePendingNavigation()` (`pending.tsx`): der alte Inhalt bleibt gedimmt stehen, kein Skeleton-Blitzen. Skeletons haben die Größe des späteren Inhalts.
- Status-Änderungen sind optimistisch, danach Toast mit „Rückgängig“.
- Dashboard-Raster mit Container-Queries (`@4xl:`), weil die Seitenleiste einklappbar ist. `@container` nie um Elemente mit `position: fixed` legen.
- `viewTransitionName` auf dasselbe Element wie `backdrop-blur` setzen.

**Entscheidungen**

- Dashboard zeigt nur echte Daten des Nutzers: neue Leads, Anfragequote (nur mit Kampagnen oder Website, sonst Kontaktquote), erste Reaktion (kürzer ist besser), Aufträge, Auftragswert. Werbekosten, Klicks und ROAS fehlen bewusst, weil es keine Anbindung an Google Ads gibt.
- Handlungsbedarf (`src/lib/dashboard/attention.ts`): neue und überfällige Leads zuerst, dann Leads ohne Bewegung, dann Aufträge ohne Auftragswert. Davor stehen fällige Wiedervorlagen.
- `/` geht für Kunden auf `/dashboard`, für Admins auf `/admin` (`homeHref()`); „kein Zugriff“-Weiterleitungen gehen auf `/dashboard`. Direkte Links überleben den Login: `?next=` bzw. beim Magic Link ein httpOnly-Cookie, beides durch `safeNextPath()` geprüft.
- Der Name in der Begrüßung steht in `user_metadata.display_name` („Mein Zugang“), sonst `profiles.full_name`. Er steuert keine Rechte.
- Eingeklappte Seitenleiste und dunkler Modus werden pro Gerät gespeichert.
- Scrollen nie über `overflow` an `<html>` oder `<body>` sperren (Tester hingen nach dem Rundgang fest): Was sich über die Seite legt, hält sie mit `holdScroll()` (`src/lib/hold-scroll.ts`) nur selbst an.
- Der Adminbereich hat nur das neue Aussehen, seine Funktionen sind unverändert.

### Kampagnen, Website, Nachrichten (2026-12-26)

Landingpages und Websites sind getrennte Bereiche, weil Adovation beides einzeln verkauft. Dazu Nachrichten an Kunden. Migration `20261226000100_campaigns_websites_messages.sql` (verträgt sich mit der App-Version davor). Anbinden und Zählweise: `docs/page-performance.md`, `docs/onboarding-neuer-kunde.md`.

**Struktur**

```
src/app/(portal)/admin/clients/[id]/campaigns, website   Reiter beim Kunden (Admin)
src/app/(portal)/admin/clients/[id]/sites/[siteId]       Seite anbinden: Anleitung, Schlüssel, Live-Prüfung (check/route.ts)
src/app/(portal)/campaigns, website                      Dasselbe für Kunden, nur wenn gebucht (src/lib/area.ts)
src/app/(portal)/admin/messages, messages                Nachrichten schreiben bzw. nachlesen; Popup in dashboard/message-popup.tsx
src/lib/campaigns.ts                                     Kampagnen und ihre Zahlen
src/lib/tracking/{connect,site-check,check-view,connection}.ts  Anleitung für Claude und die drei Prüfungen
src/lib/tracking/results.ts                              Anfragen, Quote, Aufträge je Seite
src/lib/leads/origin.ts                                  Kampagne oder Website eines Leads
src/lib/messages.ts, messages-queries.ts                 Prüfung und Abfragen der Nachrichten
```

**Datenmodell**

- `campaigns` (Kunde, Name, `ended_at`; beendete behalten ihre Zahlen). `tracking_sites` hat `kind` (`landing_page` | `website`), `campaign_id` (genau bei Landingpages) und `path`. `api_keys.site_id` und `leads.site_id`: Der Schlüssel gehört zur Seite, damit weiß das Portal, woher ein Lead kommt. Zusammengesetzte Fremdschlüssel mit `client_id` verhindern Verknüpfungen über Kunden hinweg.
- `clients.show_campaigns` und `show_website` (Standard aus) ersetzen `show_performance`, das ungenutzt bleibt. Besuche sind per RLS auf gebuchte Bereiche begrenzt (`current_client_measured_sites()`); Namen von Kampagnen und Seiten darf der Kunde immer lesen, weil sie am Lead stehen.
- `page_performance()` und `page_funnel_steps()` nehmen `p_site_ids`; `p_site_id` bleibt nur für die alte App-Version. Neu: `site_pages()`, `site_lead_summary()`.
- `messages`, `message_recipients` (beim Versand festgelegt, spätere Kunden sehen alte Nachrichten nicht), `message_reads` (pro Nutzer). Versand nur über `send_message()`. Zurückgezogene Nachrichten verschwinden beim Kunden.

**Regeln**

- Zahlen von Kampagnen und Website nie addieren. Eine Landingpage unter der Adresse der Website zählt nur für ihre Kampagne (`resolveSite()` in `track.ts`, längster passender Pfad gewinnt).
- Anfragen sind Leads der Seite; gab es keine, zählen abgeschickte Formulare.
- Die Anleitung für Claude enthält nie einen Schlüssel. Er wird einmal angezeigt und von Alex in Vercel eingetragen.
- Die Code-Prüfung ruft die Seite vom Server ab: nur https, keine privaten Adressen, Weiterleitungen nur innerhalb der hinterlegten Domains.
- Das Nachrichten-Fenster öffnet sich auf dem Dashboard erst nach dem Rundgang. Nur „Verstanden“ gilt als gelesen, Schließen nicht.

### Chat (2026-12-26)

Jeder Kunde hat einen eigenen Chat mit dem Adovation-Team, mit einem Kanal „Allgemein“ und beliebig vielen weiteren (Vorbild Discord, nur einfacher). Kunden sehen sich untereinander nicht. Die einseitigen „Nachrichten“ heißen in der Oberfläche seitdem **Ankündigungen**; Adressen und Tabellen (`messages`) sind gleich geblieben.

**Struktur**

```
supabase/migrations/20261226120000_chat.sql   Tabellen, RLS, alle Schreib-Funktionen; Tests in supabase/tests/chat.test.ts
src/lib/chat/chat.ts                          Regeln und Anordnung ohne I/O (Browser und Server)
src/lib/chat/send.ts, notify.ts               Senden bzw. Mail, I/O über deps; send-deps.ts = Produktion
src/lib/chat/queries.ts, files.ts, http.ts    Lesen (RLS), Dateien im Storage, Prüfung der eigenen Endpunkte
src/app/(portal)/chat                         Oberfläche; sync, send, history, unread, files/[messageId] als Endpunkte
src/components/shell/chat-badge.tsx           Zahl der ungelesenen Nachrichten im Menü
```

**Regeln**

- `chat_messages`, `chat_reactions` und `chat_reads` schreiben Nutzer nur über die Funktionen `chat_*` (security definer). Name und Seite (`team` | `client`) setzt die Datenbank und speichert sie an der Nachricht, weil Kunden die Profile des Teams nicht lesen dürfen.
- Kanäle legen nur Admins an. „Allgemein“ entsteht per Trigger mit dem Kunden. Archivierte Kanäle sind nur noch lesbar.
- Neue Nachrichten kommen per Abfrage (`/chat/sync`, alle 3 Sekunden, bei Ruhe seltener, nur solange die Seite sichtbar ist). Der Browser spricht so nie direkt mit Supabase und die CSP bleibt eng. `chat_channels.version` zählt jede Änderung; Nachrichten werden nur bei neuer Version übertragen. Jede neue Schreib-Funktion muss `chat_touch_channel()` aufrufen.
- Die Nachrichten-ID kommt vom Absender, ein zweiter Versuch erzeugt keine doppelte Nachricht.
- Dateien: privater Bucket `chat-files`, Zugriff nur über das Portal nach RLS-Prüfung der Nachricht. Erlaubt sind JPG, PNG, WebP, GIF, PDF, DOCX, XLSX bis 4 MB (Vercel nimmt höchstens 4,5 MB an); der Typ wird am Inhalt erkannt. Fotos verkleinert der Browser vorher, dabei fällt auch der Aufnahmeort weg. Beim Löschen einer Nachricht oder eines Kunden werden die Dateien mit gelöscht.
- E-Mail: 30 Sekunden nach dem Senden an alle auf der anderen Seite, die noch nicht gelesen haben (`chat_claim_notifications`), jeweils einzeln an die Login-Adresse. Danach erst wieder, wenn sie gelesen haben, höchstens einmal am Tag. Läuft über `after()`, also ohne Garantie, falls der Server in den 30 Sekunden beendet wird.
- Ein offener Chat füllt am Handy den ganzen Bildschirm, die Tab-Leiste ist dort ausgeblendet (`page-frame.tsx`). Die Liste ist mit `flex-col-reverse` gebaut: Scrollposition 0 ist das Ende.
- Offen: Aufbewahrungsfrist der Chats (wie bei Leads, Abschnitt 11).

### Demo zum Verschicken (2026-12-26)

`/demo` öffnet ohne Login die Kunden-Ansicht mit erfundenen Daten, beginnt mit dem Rundgang und speichert nichts. Keine Migration, keine Umgebungsvariable, kein Demo-Kunde in der Datenbank.

```
src/app/demo/route.ts     Einstieg: setzt das Cookie, liefert Titel und Bild für die Link-Vorschau (public/demo-preview.jpg)
src/lib/demo/mode.ts      Cookie `leadwon_demo` (4 Stunden), Weiche für den Proxy
src/lib/demo/data.ts      Erfundene Daten, relativ zu jetzt und sonst immer gleich
src/lib/demo/functions.ts Die lesenden Postgres-Funktionen, nachgerechnet aus diesen Daten
src/lib/demo/rest.ts      Beantwortet die Anfragen des Supabase-Clients aus dem Speicher statt über das Netz
```

- **Trennung:** Mit dem Cookie liefert `createClient()` einen Client ohne Adresse und Schlüssel des echten Projekts. Er lehnt jeden Schreibzugriff ab. Das Cookie gibt also keinen Zugriff, es tauscht nur die Datenquelle. Demo-Nutzer haben die Rolle `client`; der Service-Role-Client darf in Code, den Kunden erreichen, auch deshalb nicht vorkommen.
- **Neue Funktion einbauen:** Neue Tabellen in `data.ts` (und Verknüpfungen in `RELATIONS`) ergänzen, neue lesende RPCs in `functions.ts`. Fehlt etwas, wirft die Abfrage einen Fehler und die Seite zeigt ihn in der Demo; `e2e/demo.spec.ts` ruft alle Bereiche auf. Neue Server Actions für Kunden prüfen `session.demo` und antworten mit `DEMO_NOTICE`.
- Der Chat in der Demo hat keine Dateien, weil die im Storage liegen. Senden, Bearbeiten und Reagieren antworten mit `DEMO_NOTICE`.
- Rundgang, gelesene Ankündigungen und gelesene Chat-Kanäle merkt sich das Cookie des Besuchers. Jeder Aufruf von `/demo` beginnt von vorn.
- Login, Mail-Links und Links zu echten Leads beenden die Demo von selbst. „Demo beenden“ meldet einen daneben angemeldeten Nutzer nicht ab.
- Admins öffnen sie über „Demo öffnen“ im Konto-Menü (am Handy unter „Mehr“) und in der Suche. Ihre Anmeldung bleibt, „Demo beenden“ führt zurück auf `/admin`. Nie per `<Link>` verlinken, das Vorladen würde schon in die Demo wechseln.
- Alle Demo-IDs beginnen mit `de300000-`. Telefonnummern stammen aus den Bereichen, die die Bundesnetzagentur für Film und Beispiele freihält, E-Mail-Adressen von example.com.

### Start-Animation (2026-12-26)

Cursor bilden das Logo und bauen dann die echte Startseite zusammen (`/dashboard`, für Admins `/admin`). Keine Migration, keine neue Abhängigkeit.

- **Wann:** einmal pro Browser-Tab (`sessionStorage`, `src/lib/opening/session.ts`), nicht beim Neuladen und nicht beim Zurückkommen in einen offenen Tab. Wer den Tab über einen anderen Link öffnet (z. B. zu einem Lead aus einer Mail), landet direkt dort und sieht sie auch später nicht. `/demo` setzt den Merker zurück und spielt sie immer ab. Überspringbar, entfällt bei `prefers-reduced-motion`.
- **Aufbau:** Ablauf als reine Zeitfunktion in `src/lib/opening/plan.ts`, Zeichnung in `src/components/opening/`. Die Seite wird nur über pausierte Web Animations bewegt, nie verändert.
- Was mitspielt, trägt `data-intro="paint|wipe|drag"` (Listenpunkte darin erscheinen einzeln), das Logo `data-intro-logo`. `PageHeader`, `Card` und `PipelineHero` haben es schon; neue Teile der Startseiten brauchen es, sonst stehen sie von Anfang an da.
- Was sich von selbst über die Seite legt (Rundgang, Nachrichten), wartet mit `useOpening()` auf das Ende.
- E2E: `skipOpening()` in `e2e/helpers.ts` schaltet sie ab, `login()` macht das schon.

### Ruhigeres Dashboard (2026-12-26)

Alex: Bauunternehmer sind meist nicht technisch, es standen zu viele Zahlen da. Keine Funktion entfernt, keine Migration.

- Reihenfolge: Begrüßung mit einem Satz, wer wartet (`waitingText`), Handlungsbedarf mit beschrifteten Knöpfen, „Ihre Zahlen“ mit genau drei Zahlen (`mainMetrics`: Leads, Aufträge, Auftragswert) und Vergleich in Worten statt Prozent (`comparisonText`), dann eine Karte mit „Neueste Leads | Letzte Aktivität“ (`recent-tabs.tsx`).
- Prozentwerte, Trends, Anfragequote, erste Reaktion, Diagramm, Wochensatz und Schnellzugriff stehen in „Alle Zahlen und Verlauf“, anfangs zugeklappt. Neue Kennzahlen gehören dorthin, nicht nach oben.
- Lead-Liste am Handy: PLZ und Eingang in einer Zeile, die Herkunft steht am Computer und im Lead (Admins sehen sie auch am Handy). Kampagnen zeigen Anfragen, Aufträge und Auftragswert groß, Besucher und Quote als Zeile darunter. Die Auswertung rundet oben auf ganze Euro.

### Push aufs Handy (2026-12-22)

Neue Leads melden sich als Push-Nachricht, zusätzlich zur E-Mail. Seite `/handy` („Push aufs Handy“ im Konto-Menü, am Handy unter „Mehr“), Hinweis auf der Leads-Seite am Handy, solange es dort nicht eingeschaltet ist.

- **Struktur:** `src/lib/push/` (`notify.ts` = Text, Versandablauf mit deps; `push-deps.ts` = Produktion mit `web-push`; `subscription.ts` = Prüfung; `devices.ts` = Geräte des Nutzers), `public/sw.js` (Service Worker, kein Caching), `src/app/manifest.ts` (Installation als App), `src/app/(portal)/handy`.
- **Migration** `20261222010000_push_subscriptions.sql`: Tabelle `push_subscriptions` (ein Gerät je Zeile, höchstens 10 pro Nutzer). Jeder sieht und löscht nur die eigenen Geräte, auch Admins; Schreiben nur über `save_push_subscription()`.
- **Empfänger:** Nutzer des Kunden und alle Admins, die es eingeschaltet haben. Admins sehen den Kundennamen im Text. Kein Push bei Spam und Test-Leads. Schlägt Push fehl, wird nur geloggt.
- **Inhalt:** Name, PLZ, Anliegen (Feld `problem`). Telefon und E-Mail nie, weil der Text auf dem Sperrbildschirm steht.
- **Schlüssel (VAPID)** werden aus `MAIL_LINK_SECRET` abgeleitet, keine eigene Variable. Ohne die Variable gibt es kein Push. Wird sie geändert, muss jedes Gerät Push neu einschalten.
- **iPhone:** Push geht nur, wenn das Portal auf dem Home-Bildschirm liegt (ab iOS 16.4); `/handy` zeigt dort zuerst die Anleitung. Format „Declarative Web Push“, ältere Geräte und andere Browser laufen über `sw.js`.
- Gesendet wird nur an die Push-Dienste von Apple, Google, Mozilla und Microsoft (`isPushServiceUrl`).
- **Abmelden** gilt seitdem nur für das aktuelle Gerät (`scope: "local"`) und schaltet dort Push aus. Sonst würde Abmelden am Computer die App auf dem Handy mit abmelden.
- **Demo:** `/handy` erklärt die Funktion dort nur, die Server Actions antworten mit `DEMO_NOTICE`. Der Hinweis steht bewusst nicht auf dem ruhigen Dashboard, nur auf der Leads-Seite.
