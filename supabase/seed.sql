-- Local development seed data. Runs automatically on `supabase db reset`.
-- Everything here is fake. Never run this against production.
--
-- Logins (magic link, see Inbucket/Mailpit at http://127.0.0.1:54324):
--   admin@adovation.test        -> admin
--   kunde-a@example.com         -> client "Abdichtung Muster GmbH"
--   kunde-b@example.com         -> client "Dachbau Beispiel KG"
--   kunde-a2@example.com        -> client "Abdichtung Muster GmbH" (used by the password e2e test)

-- ---------------------------------------------------------------------------
-- Auth users (+ email identities so magic-link sign-in works locally)
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email, '', now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(),
  '', '', '', ''
from (values
  ('00000000-0000-4000-a000-000000000001'::uuid, 'admin@adovation.test'),
  ('00000000-0000-4000-a000-0000000000a1'::uuid, 'kunde-a@example.com'),
  ('00000000-0000-4000-a000-0000000000b1'::uuid, 'kunde-b@example.com'),
  ('00000000-0000-4000-a000-0000000000a2'::uuid, 'kunde-a2@example.com')
) as u(id, email);

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       now(), now(), now()
from auth.users u
where u.id in (
  '00000000-0000-4000-a000-000000000001',
  '00000000-0000-4000-a000-0000000000a1',
  '00000000-0000-4000-a000-0000000000b1',
  '00000000-0000-4000-a000-0000000000a2'
);

-- ---------------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------------
insert into public.clients (id, name, slug, notification_emails, field_config) values
(
  '10000000-0000-4000-a000-00000000000a',
  'Abdichtung Muster GmbH',
  'abdichtung-muster',
  array['kunde-a@example.com'],
  '[
    {"key": "gebaeudetyp", "label": "Gebäudetyp", "type": "text", "required": false},
    {"key": "eigentum", "label": "Eigentumsverhältnis", "type": "text", "required": false},
    {"key": "problem", "label": "Problem", "type": "text", "required": false},
    {"key": "auftreten", "label": "Auftreten des Problems", "type": "text", "required": false},
    {"key": "kostenuebernahme", "label": "Kostenübernahme", "type": "text", "required": false}
  ]'
),
(
  '10000000-0000-4000-a000-00000000000b',
  'Dachbau Beispiel KG',
  'dachbau-beispiel',
  array['kunde-b@example.com'],
  '[
    {"key": "dachart", "label": "Dachart", "type": "text", "required": false},
    {"key": "dachflaeche", "label": "Dachfläche (m²)", "type": "number", "required": false}
  ]'
);

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
insert into public.profiles (id, role, client_id, full_name) values
  ('00000000-0000-4000-a000-000000000001', 'admin', null, 'Admin Lokal'),
  ('00000000-0000-4000-a000-0000000000a1', 'client', '10000000-0000-4000-a000-00000000000a', 'Thomas Keller'),
  ('00000000-0000-4000-a000-0000000000b1', 'client', '10000000-0000-4000-a000-00000000000b', 'Martin Brandt'),
  ('00000000-0000-4000-a000-0000000000a2', 'client', '10000000-0000-4000-a000-00000000000a', 'Julia Keller');

-- ---------------------------------------------------------------------------
-- API keys for local testing (only hashes are stored; the plain keys are listed
-- here because they are fake and only valid against a local database)
--   adv_live_seedKeyClientA_localDevelopmentOnly_000000A
--   adv_live_seedKeyClientB_localDevelopmentOnly_000000B
-- ---------------------------------------------------------------------------
insert into public.api_keys (client_id, key_hash, key_prefix, label) values
  ('10000000-0000-4000-a000-00000000000a',
   encode(sha256(convert_to('adv_live_seedKeyClientA_localDevelopmentOnly_000000A', 'UTF8')), 'hex'),
   'adv_live_seedKeyC', 'Landingpage Keller (Seed)'),
  ('10000000-0000-4000-a000-00000000000b',
   encode(sha256(convert_to('adv_live_seedKeyClientB_localDevelopmentOnly_000000B', 'UTF8')), 'hex'),
   'adv_live_seedKeyC', 'Landingpage Dach (Seed)');

-- ---------------------------------------------------------------------------
-- Leads
-- ---------------------------------------------------------------------------
insert into public.leads (
  id, client_id, created_at, name, phone, email, postal_code, fields, status, deal_value, closed_at,
  landing_page, campaign, utm_source, utm_medium, utm_campaign, utm_term, gclid, is_test
) values
  ('20000000-0000-4000-a000-0000000000a1', '10000000-0000-4000-a000-00000000000a', now() - interval '20 minutes',
   'Max Muster', '0170 1234567', 'max@example.de', '63128',
   '{"gebaeudetyp":"Einfamilienhaus","eigentum":"Eigentümer","problem":"Feuchter Keller","auftreten":"Seit einigen Monaten","kostenuebernahme":"Selbst"}',
   'new', null, null, 'https://abdichtung-muster.example/keller', 'abdichtung-keller', 'google', 'cpc', 'Keller Abdichtung', 'keller abdichten', 'seed-gclid-a1', false),
  ('20000000-0000-4000-a000-0000000000a2', '10000000-0000-4000-a000-00000000000a', now() - interval '2 days',
   'Erika Beispiel', '06074 987654', null, '63303',
   '{"gebaeudetyp":"Mehrfamilienhaus","eigentum":"Eigentümer","problem":"Nasse Wände","auftreten":"Nach Starkregen"}',
   'contacted', null, null, 'https://abdichtung-muster.example/keller', 'abdichtung-keller', 'google', 'cpc', 'Keller Abdichtung', 'nasse wand', 'seed-gclid-a2', false),
  ('20000000-0000-4000-a000-0000000000a3', '10000000-0000-4000-a000-00000000000a', now() - interval '9 days',
   'Hans Probe', null, 'hans.probe@example.de', '60311',
   '{"gebaeudetyp":"Reihenhaus","eigentum":"Mieter","problem":"Schimmel"}',
   'appointment', null, null, 'https://abdichtung-muster.example/schimmel', 'abdichtung-schimmel', 'google', 'cpc', 'Schimmel', 'schimmel keller', null, false),
  ('20000000-0000-4000-a000-0000000000a4', '10000000-0000-4000-a000-00000000000a', now() - interval '21 days',
   'Petra Demo', '0151 2223334', 'petra@example.de', '64283',
   '{"gebaeudetyp":"Einfamilienhaus","eigentum":"Eigentümer","problem":"Feuchter Keller","kostenuebernahme":"Versicherung"}',
   'won', 12500.00, now() - interval '5 days', 'https://abdichtung-muster.example/keller', 'abdichtung-keller', 'google', 'cpc', 'Keller Abdichtung', 'kellerabdichtung kosten', 'seed-gclid-a4', false),
  ('20000000-0000-4000-a000-0000000000a5', '10000000-0000-4000-a000-00000000000a', now() - interval '30 days',
   'Klaus Fiktiv', '0160 5556667', null, '65428',
   '{"problem":"Risse im Mauerwerk"}',
   'lost', null, now() - interval '25 days', 'https://abdichtung-muster.example/keller', 'abdichtung-keller', 'google', 'cpc', 'Keller Abdichtung', null, null, false),
  ('20000000-0000-4000-a000-0000000000a6', '10000000-0000-4000-a000-00000000000a', now() - interval '1 hour',
   'Test', '0000 000000', 'test@adovation.test', '00000',
   '{}', 'new', null, null, 'https://abdichtung-muster.example/keller', null, null, null, null, null, null, true),
  ('20000000-0000-4000-a000-0000000000b1', '10000000-0000-4000-a000-00000000000b', now() - interval '3 hours',
   'Sabine Dach', '0171 7778889', 'sabine@example.de', '80331',
   '{"dachart":"Satteldach","dachflaeche":140}',
   'new', null, null, 'https://dachbau-beispiel.example/', 'dach-sanierung', 'google', 'cpc', 'Dachsanierung', 'dach sanieren', 'seed-gclid-b1', false),
  ('20000000-0000-4000-a000-0000000000b2', '10000000-0000-4000-a000-00000000000b', now() - interval '6 days',
   'Jürgen Ziegel', '089 1112223', null, '81539',
   '{"dachart":"Flachdach"}',
   'contacted', null, null, 'https://dachbau-beispiel.example/', 'dach-sanierung', 'google', 'cpc', 'Flachdach', 'flachdach abdichten', null, false),
  ('20000000-0000-4000-a000-0000000000b3', '10000000-0000-4000-a000-00000000000b', now() - interval '40 days',
   'Spam Bot', null, 'spam@example.invalid', null,
   '{}', 'invalid', null, null, 'https://dachbau-beispiel.example/', null, null, null, null, null, null, false);

-- ---------------------------------------------------------------------------
-- Follow-ups: one overdue, one due today, one later (days in Berlin time)
-- ---------------------------------------------------------------------------
update public.leads l
set follow_up_on = (now() at time zone 'Europe/Berlin')::date + f.days, follow_up_note = f.note
from (values
  ('20000000-0000-4000-a000-0000000000a3'::uuid, -2, 'Nach dem Termin: Angebot schicken'),
  ('20000000-0000-4000-a000-0000000000a2'::uuid, 0, 'Rückruf vormittags'),
  ('20000000-0000-4000-a000-0000000000b2'::uuid, 4, 'Entscheidung abfragen')
) as f(id, days, note)
where l.id = f.id;

-- ---------------------------------------------------------------------------
-- Lead history
-- ---------------------------------------------------------------------------
insert into public.lead_events (lead_id, type, from_status, to_status, note, actor, created_at) values
  ('20000000-0000-4000-a000-0000000000a1', 'email_sent', null, null, 'Benachrichtigung an Kunde gesendet', null, now() - interval '20 minutes'),
  ('20000000-0000-4000-a000-0000000000a2', 'status_change', 'new', 'contacted', null, '00000000-0000-4000-a000-0000000000a1', now() - interval '1 day'),
  ('20000000-0000-4000-a000-0000000000a2', 'note', null, null, 'Rückruf am Donnerstag vereinbart.', '00000000-0000-4000-a000-0000000000a1', now() - interval '1 day'),
  ('20000000-0000-4000-a000-0000000000a4', 'status_change', 'appointment', 'won', null, '00000000-0000-4000-a000-0000000000a1', now() - interval '5 days'),
  ('20000000-0000-4000-a000-0000000000b2', 'status_change', 'new', 'contacted', null, '00000000-0000-4000-a000-0000000000b1', now() - interval '5 days');

-- ---------------------------------------------------------------------------
-- Campaigns and websites: client A has two campaigns (one ended), a landing page
-- with 60 days of fake visits and a website; it sees both areas. Client B has a
-- campaign whose landing page is not connected yet and sees neither (default).
-- "localhost" lets a local test page send events (the admin form only accepts
-- public domains).
-- ---------------------------------------------------------------------------
update public.clients set show_campaigns = true, show_website = true
where id = '10000000-0000-4000-a000-00000000000a';

insert into public.campaigns (id, client_id, name, created_at, ended_at) values
  ('40000000-0000-4000-a000-0000000000a1', '10000000-0000-4000-a000-00000000000a', 'Keller abdichten', now() - interval '60 days', null),
  ('40000000-0000-4000-a000-0000000000a2', '10000000-0000-4000-a000-00000000000a', 'Schimmel im Herbst', now() - interval '90 days', now() - interval '8 days'),
  ('40000000-0000-4000-a000-0000000000b1', '10000000-0000-4000-a000-00000000000b', 'Dachsanierung', now() - interval '45 days', null);

insert into public.tracking_sites (id, client_id, site_id, label, domains, kind, campaign_id) values
  ('30000000-0000-4000-a000-0000000000a1', '10000000-0000-4000-a000-00000000000a',
   'abdichtung-muster-seed01', 'Landingpage Keller (Seed)', array['abdichtung-muster.example', 'localhost'],
   'landing_page', '40000000-0000-4000-a000-0000000000a1'),
  ('30000000-0000-4000-a000-0000000000a2', '10000000-0000-4000-a000-00000000000a',
   'abdichtung-muster-seed02', 'Landingpage Schimmel (Seed)', array['schimmel.abdichtung-muster.example'],
   'landing_page', '40000000-0000-4000-a000-0000000000a2'),
  ('30000000-0000-4000-a000-0000000000a3', '10000000-0000-4000-a000-00000000000a',
   'abdichtung-muster-seed03', 'Hauptseite (Seed)', array['www.abdichtung-muster-firma.example'], 'website', null),
  ('30000000-0000-4000-a000-0000000000b1', '10000000-0000-4000-a000-00000000000b',
   'dachbau-beispiel-seed01', 'Landingpage Dach (Seed)', '{}', 'landing_page', '40000000-0000-4000-a000-0000000000b1');

update public.api_keys set site_id = '30000000-0000-4000-a000-0000000000a1' where label = 'Landingpage Keller (Seed)';
update public.leads set site_id = '30000000-0000-4000-a000-0000000000a1'
where client_id = '10000000-0000-4000-a000-00000000000a' and landing_page like '%/keller';
update public.leads set site_id = '30000000-0000-4000-a000-0000000000a2'
where client_id = '10000000-0000-4000-a000-00000000000a' and landing_page like '%/schimmel';

with visitors as (
  select d, i, abs(('x' || substr(md5(d || '-' || i), 1, 8))::bit(32)::int) as r
  from generate_series(0, 59) as d, generate_series(1, 25 + (d * 37) % 20) as i
),
visits as (
  select
    md5('seed-visitor-' || d || '-' || i) as visitor_hash,
    date_trunc('day', now()) - make_interval(days => d) + make_interval(mins => 7 * 60 + r % 840) as started_at,
    case when r % 1000 < 550 then 0 when r % 1000 < 610 then 1 when r % 1000 < 640 then 2
         when r % 1000 < 760 then 3 when r % 1000 < 790 then 4 when r % 1000 < 830 then 5
         when r % 1000 < 860 then 6 else 7 end as stage,
    case when (r / 1000) % 10 < 6 then 'google' else null end as utm_source,
    case (r / 1000) % 10 when 6 then 'facebook.com' when 7 then 'facebook.com' when 9 then 'bing.com' else null end as referrer_host,
    case when (r / 10000) % 3 = 2 then 'desktop' else 'mobile' end as device,
    case when (r / 1000) % 10 < 6 then (case when (r / 30000) % 2 = 0 then 'variante-a' else 'variante-b' end) end as utm_content
  from visitors
)
insert into public.page_events (site_id, created_at, event, step, path, referrer_host, utm_source, utm_medium,
                                utm_campaign, utm_content, device, visitor_hash)
select '30000000-0000-4000-a000-0000000000a1', v.started_at + make_interval(secs => s.offset_s), s.event, s.step,
       s.path, v.referrer_host, v.utm_source, case when v.utm_source is not null then 'cpc' end,
       case when v.utm_source is not null then 'keller-abdichtung' end, v.utm_content, v.device, v.visitor_hash
from visits v
cross join lateral (values
  (0, 0, 'page_view', '/', '/'),
  (0, 1, 'step_view', 'Landingpage', '/'),
  (1, 40, 'step_view', 'Demo-Anfrage', '/demo-anfrage'),
  (2, 55, 'step_view', 'Quiz: Gebäudetyp', '/demo-anfrage'),
  (3, 75, 'step_view', 'Quiz: Problem', '/demo-anfrage'),
  (4, 110, 'step_view', 'Kontaktdaten', '/demo-anfrage'),
  (5, 160, 'form_submit', 'Kontaktdaten', '/demo-anfrage'),
  (6, 170, 'step_view', 'Termin buchen', '/termin-buchen'),
  (7, 280, 'booking', 'Termin buchen', '/termin-buchen')
) as s(min_stage, offset_s, event, step, path)
where v.stage >= s.min_stage and v.started_at <= now();

-- Website of client A: visitors look at one to four pages.
with visitors as (
  select d, i, abs(('x' || substr(md5('web-' || d || '-' || i), 1, 8))::bit(32)::int) as r
  from generate_series(0, 59) as d, generate_series(1, 12 + (d * 23) % 14) as i
),
views as (
  select v.*, n, (array['/', '/leistungen', '/referenzen', '/kontakt', '/ueber-uns'])[1 + (case when n = 0 then (v.r / 7) % 3 / 2 else (v.r / (n * 11)) % 5 end)] as path
  from visitors v cross join generate_series(0, 3) as n
  where n <= v.r % 4
)
insert into public.page_events (site_id, created_at, event, step, path, referrer_host, device, visitor_hash)
select '30000000-0000-4000-a000-0000000000a3',
       date_trunc('day', now()) - make_interval(days => d) + make_interval(mins => 7 * 60 + r % 840, secs => n * 35),
       'page_view', path, path, (array['google.com', 'google.com', 'bing.com', null, 'instagram.com'])[1 + (r / 100) % 5],
       case when (r / 10000) % 5 < 2 then 'desktop' else 'mobile' end, md5('seed-web-' || d || '-' || i)
from views
where date_trunc('day', now()) - make_interval(days => d) + make_interval(mins => 7 * 60 + r % 840, secs => n * 35) <= now();

-- ---------------------------------------------------------------------------
-- Chat: a conversation in the first channel of client A and a second channel.
-- The channels "Allgemein" come with the clients.
-- ---------------------------------------------------------------------------
insert into public.chat_channels (id, client_id, name) values
  ('50000000-0000-4000-a000-0000000000a2', '10000000-0000-4000-a000-00000000000a', 'Landingpage');

insert into public.chat_messages (id, channel_id, client_id, author_id, author_name, author_side, body, created_at)
select v.id::uuid, c.id, c.client_id, v.author::uuid, v.name, v.side, v.body, now() - v.age::interval
from public.chat_channels c
join (values
  ('60000000-0000-4000-a000-000000000001', 'Allgemein', '00000000-0000-4000-a000-000000000001', 'Admin Lokal', 'team',
   'Hallo Herr Keller, die neue Kampagne „Keller abdichten“ läuft seit heute Morgen.', '2 days 3 hours'),
  ('60000000-0000-4000-a000-000000000002', 'Allgemein', '00000000-0000-4000-a000-0000000000a1', 'Thomas Keller', 'client',
   'Super, danke! Es kam auch schon die erste Anfrage rein.', '2 days 2 hours'),
  ('60000000-0000-4000-a000-000000000003', 'Allgemein', '00000000-0000-4000-a000-0000000000a1', 'Thomas Keller', 'client',
   'Können wir im Januar auch Darmstadt dazunehmen?', '5 hours'),
  ('60000000-0000-4000-a000-000000000004', 'Landingpage', '00000000-0000-4000-a000-0000000000a1', 'Thomas Keller', 'client',
   'Ich schicke Ihnen morgen Fotos von der Baustelle für die Seite.', '1 day')
) as v(id, channel, author, name, side, body, age) on v.channel = c.name
where c.client_id = '10000000-0000-4000-a000-00000000000a';

insert into public.chat_reads (channel_id, user_id, side, last_read_at)
select c.id, '00000000-0000-4000-a000-0000000000a1', 'client', now()
from public.chat_channels c where c.client_id = '10000000-0000-4000-a000-00000000000a';
