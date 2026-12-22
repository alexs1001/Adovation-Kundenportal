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
6. **Authentication > Emails > SMTP Settings**: „Enable custom SMTP“ an (der eingebaute Supabase-Versand schickt nur wenige Mails pro Stunde und nur an Team-Mitglieder). Erst wenn die Domain bei Resend bestätigt ist (Abschnitt 2):
   - Sender email `portal@adovation.de`, Sender name `LeadWon`
   - Host `smtp.resend.com`, Port `465`, Username `resend`
   - Password: ein eigener Resend-API-Schlüssel nur für Supabase (siehe Abschnitt 2)
   - Danach unter **Authentication > Rate Limits** „Rate limit for sending emails“ prüfen (Standard 30 pro Stunde reicht).
7. Ersten Admin anlegen: **Authentication > Users > Invite user** mit Alex' Adresse, danach im SQL-Editor:
   ```sql
   insert into public.profiles (id, role, full_name)
   select id, 'admin', 'Alexander Schmidt' from auth.users where email = '<alex-adresse>';
   ```
   Weitere Admins (Oscar) danach direkt im Portal unter **Kunden > Admins** einladen.

## 2. Resend

Free-Tarif reicht: 3.000 Mails im Monat, höchstens 100 am Tag, eine eigene Domain. Wird es mehr, ist der nächste Tarif nötig.

1. Domain `adovation.de` ist in Resend angelegt (Region **EU, Irland**, ohne Öffnungs- und Klick-Tracking). Die DNS-Einträge liegen bei IONOS und betreffen nur Unteradressen, das bestehende Postfach von adovation.de bleibt unberührt:

   | Typ   | Name (Host)         | Wert                                                             |
   | ----- | ------------------- | ---------------------------------------------------------------- |
   | TXT   | `resend._domainkey` | DKIM-Schlüssel aus Resend (Domains > adovation.de)               |
   | MX    | `send`              | `feedback-smtp.eu-west-1.amazonses.com`, Priorität 10            |
   | TXT   | `send`              | `v=spf1 include:amazonses.com ~all`                              |
   | CNAME | `rsend`             | `send.forge.rmta.net`                                            |
   | TXT   | `_dmarc`            | `v=DMARC1; p=none;` (empfohlen, nur falls noch keiner existiert) |

   Am einfachsten über den Ein-Klick-Link, den Resend für IONOS anbietet (Domains > adovation.de > „Auto configure“).

2. Zwei API-Schlüssel unter **API Keys** anlegen, beide mit „Sending access“ und auf die Domain `adovation.de` beschränkt:
   - `portal-vercel` → in Vercel als `RESEND_API_KEY`
   - `supabase-smtp` → in Supabase als SMTP-Passwort (Abschnitt 1, Schritt 6)

   Getrennte Schlüssel, damit einer gesperrt werden kann, ohne den anderen Versand zu stoppen. Den Schlüssel zeigt Resend nur einmal an.

3. Prüfen: Im Portal unter **Kunden** unten „E-Mail-Versand“ auf „Testmail an mich senden“ tippen. Die Karte zeigt auch, ob die Variablen fehlen.

## 3. Vercel

1. Projekt aus dem GitHub-Repo importieren. Zum privaten Testen reicht Hobby; für geschäftliche Nutzung ist **Vercel Pro** nötig.
2. Region der Functions: `fra1` (Frankfurt), nah an Supabase. Ist in `vercel.json` festgelegt.
3. Umgebungsvariablen (Production):

   | Variable                        | Wert                                                                                                             |
   | ------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
   | `NEXT_PUBLIC_SUPABASE_URL`      | Supabase > Project Settings > API > Project URL                                                                  |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon/publishable key                                                                                             |
   | `SUPABASE_SERVICE_ROLE_KEY`     | service_role/secret key (nur Server)                                                                             |
   | `RESEND_API_KEY`                | aus Resend                                                                                                       |
   | `ADMIN_BCC_EMAIL`               | interne Kopie aller Lead-Mails und Fehlerwarnungen, ein Postfach, das jemand liest                               |
   | `NEXT_PUBLIC_APP_URL`           | `https://portal.adovation.de`                                                                                    |
   | `CRON_SECRET`                   | zufällige Zeichenkette, mind. 16 Zeichen (schützt die Erinnerungs-Route)                                         |
   | `MAIL_LINK_SECRET`              | zufällige Zeichenkette, mind. 32 Zeichen (signiert die Status-Links in Lead-Mails, Grundlage der Push-Schlüssel) |
   | `MAIL_FROM`                     | optional, Standard `Adovation Lead System <leads@adovation.de>`                                                  |

4. Erinnerungsmails: `/api/cron/reminders` muss alle 10–15 Minuten aufgerufen werden (Header `Authorization: Bearer <CRON_SECRET>`). Auf Vercel Pro in `vercel.json` eintragen:
   `"crons": [{ "path": "/api/cron/reminders", "schedule": "*/10 * * * *" }]`. Vercel Hobby erlaubt nur einen Lauf pro Tag, das reicht für die 1-Stunden-Erinnerung nicht. Ohne `RESEND_API_KEY` antwortet die Route nur mit `skipped`.
5. Domain `portal.adovation.de` (im Projekt hinzugefügt am 2026-12-18). DNS bei IONOS (Nameserver `ui-dns`): ein CNAME-Eintrag, Hostname `portal`, zeigt auf `52b80b46048b792d.vercel-dns-017.com` (Wert, den Vercel für dieses Projekt empfiehlt; `cname.vercel-dns.com` geht ebenfalls). Die übrigen Einträge von `adovation.de` (Website, E-Mail, Resend) bleiben unberührt. Sobald Vercel die Domain als gültig meldet: `NEXT_PUBLIC_APP_URL` auf `https://portal.adovation.de` setzen und neu deployen (die Variable steckt in Login-Links, Einladungen, Lead-Mails und Status-Links). `adovation-kundenportal.vercel.app` bleibt als Ausweichadresse erreichbar.

## 4. Abnahme

1. Im Portal anmelden, Pilotkunden anlegen (siehe `docs/onboarding-neuer-kunde.md`).
2. Schlüssel erzeugen, in der Landingpage eintragen, Test-Lead „Test“ schicken, im Portal prüfen.
3. Echten Probe-Lead mit Adovation-Empfänger schicken und Mail prüfen.
4. Kundenzugang einladen und Anmeldung am Handy testen.
