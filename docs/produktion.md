# Produktion einrichten

Was für den Livegang nötig ist.

> **Stand 2026-12-15 (Entscheidung Alex):** Solange das Portal nur privat getestet wird und keine Kunden oder echten Leads darüber laufen, werden die kostenlosen Tarife genutzt (Supabase Free, Vercel Hobby). Vor dem ersten echten Kunden auf Supabase Pro und Vercel Pro wechseln (Gründe: Vercel Hobby ist nur für nicht-kommerzielle Nutzung erlaubt; Supabase Free pausiert inaktive Projekte und hat keine automatischen Backups). Der Wechsel geht ohne Umzug. **Alle Schritte hier macht Alex** (Konten, Tarife, Zugangsdaten, DNS); Claude ändert nichts an Produktion ohne ausdrückliche Zustimmung.

## 1. Supabase

1. Projekt anlegen, Region **EU Central (Frankfurt)**. Zum Testen reicht Free; vor echten Kunden **Pro-Tarif** (Free pausiert inaktive Projekte nach etwa einer Woche).
2. Migrationen einspielen (vom eigenen Rechner):
   ```bash
   npx supabase login
   npx supabase link --project-ref <projekt-ref>
   npx supabase db push
   ```
   Die Seed-Daten (`supabase/seed.sql`) **nicht** in Produktion einspielen.
3. **Authentication > Sign In / Providers**: E-Mail an, „Allow new users to sign up“ **aus** (Zugänge nur per Einladung). Der Passwort-Login braucht keine weitere Einstellung. Optional: „Minimum password length“ auf 10 (prüft die App ohnehin); „Prevent use of leaked passwords“ gibt es erst im Pro-Tarif.
4. **Authentication > URL Configuration**: Site URL `https://portal.adovation.de`, Redirect URLs `https://portal.adovation.de/auth/confirm` und als Ausweichadresse `https://adovation-kundenportal.vercel.app/auth/confirm`.
5. **Authentication > Email Templates**: „Magic Link“ und „Invite user“ mit dem Inhalt aus `supabase/templates/magic_link.html` und `supabase/templates/invite.html` ersetzen, Betreff wie in `supabase/config.jsonc`.
6. **Authentication > SMTP Settings**: eigenes SMTP aktivieren (Supabase-eigener Versand ist stark begrenzt). Mit Resend: Host `smtp.resend.com`, Port `465`, Benutzer `resend`, Passwort = Resend-API-Key, Absender z. B. `portal@adovation.de`.
7. Ersten Admin anlegen: **Authentication > Users > Invite user** mit Alex' Adresse, danach im SQL-Editor:
   ```sql
   insert into public.profiles (id, role, full_name)
   select id, 'admin', 'Alexander Schmidt' from auth.users where email = '<alex-adresse>';
   ```
   Weitere Admins (Oscar) danach direkt im Portal unter **Kunden > Admins** einladen.

## 2. Resend

1. Domain `adovation.de` verifizieren (SPF, DKIM, DMARC-Einträge im DNS), Region EU wählen, falls angeboten.
2. API-Key mit Sende-Rechten erzeugen.

## 3. Vercel

1. Projekt aus dem GitHub-Repo importieren. Zum privaten Testen reicht Hobby; für geschäftliche Nutzung ist **Vercel Pro** nötig.
2. Region der Functions: `fra1` (Frankfurt), nah an Supabase. Ist in `vercel.json` festgelegt.
3. Umgebungsvariablen (Production):

   | Variable                        | Wert                                                                               |
   | ------------------------------- | ---------------------------------------------------------------------------------- |
   | `NEXT_PUBLIC_SUPABASE_URL`      | Supabase > Project Settings > API > Project URL                                    |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon/publishable key                                                               |
   | `SUPABASE_SERVICE_ROLE_KEY`     | service_role/secret key (nur Server)                                               |
   | `RESEND_API_KEY`                | aus Resend                                                                         |
   | `ADMIN_BCC_EMAIL`               | interne Kopie aller Lead-Mails, z. B. `leads@adovation.de`                         |
   | `NEXT_PUBLIC_APP_URL`           | `https://portal.adovation.de`                                                      |
   | `CRON_SECRET`                   | zufällige Zeichenkette, mind. 16 Zeichen (schützt die Erinnerungs-Route)           |
   | `MAIL_LINK_SECRET`              | zufällige Zeichenkette, mind. 32 Zeichen (signiert die Status-Links in Lead-Mails) |
   | `MAIL_FROM`                     | optional, Standard `Adovation Lead System <leads@adovation.de>`                    |

4. Erinnerungsmails: `/api/cron/reminders` muss alle 10–15 Minuten aufgerufen werden (Header `Authorization: Bearer <CRON_SECRET>`). Auf Vercel Pro in `vercel.json` eintragen:
   `"crons": [{ "path": "/api/cron/reminders", "schedule": "*/10 * * * *" }]`. Vercel Hobby erlaubt nur einen Lauf pro Tag, das reicht für die 1-Stunden-Erinnerung nicht. Ohne `RESEND_API_KEY` antwortet die Route nur mit `skipped`.
5. Domain `portal.adovation.de` (im Projekt hinzugefügt am 2026-12-18). DNS bei IONOS (Nameserver `ui-dns`): ein CNAME-Eintrag, Hostname `portal`, zeigt auf `52b80b46048b792d.vercel-dns-017.com` (Wert, den Vercel für dieses Projekt empfiehlt; `cname.vercel-dns.com` geht ebenfalls). Die übrigen Einträge von `adovation.de` (Website, E-Mail, Resend) bleiben unberührt. Sobald Vercel die Domain als gültig meldet: `NEXT_PUBLIC_APP_URL` auf `https://portal.adovation.de` setzen und neu deployen (die Variable steckt in Login-Links, Einladungen, Lead-Mails und Status-Links). `adovation-kundenportal.vercel.app` bleibt als Ausweichadresse erreichbar.

## 4. Abnahme

1. Im Portal anmelden, Pilotkunden anlegen (siehe `docs/onboarding-neuer-kunde.md`).
2. Schlüssel erzeugen, in der Landingpage eintragen, Test-Lead „Test“ schicken, im Portal prüfen.
3. Echten Probe-Lead mit Adovation-Empfänger schicken und Mail prüfen.
4. Kundenzugang einladen und Anmeldung am Handy testen.
