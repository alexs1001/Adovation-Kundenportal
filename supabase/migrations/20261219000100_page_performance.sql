-- Page performance: cookieless visit tracking of client landing pages / funnels.
-- See CLAUDE.md section 13 ("Page-Performance").
--
-- Privacy model: no cookies, no IP addresses. The tracking endpoint stores a
-- visitor hash sha256(ip + user agent + daily salt + site_id). The salt lives in
-- tracking_salts, is created per Berlin calendar day and deleted the day after,
-- so hashes cannot be linked across days or traced back to a person.

-- ---------------------------------------------------------------------------
-- Tracked sites per client. site_id is public (it is part of the snippet);
-- domains are the hostnames allowed to send events (CORS + origin check).
-- ---------------------------------------------------------------------------

create table public.tracking_sites (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  site_id text not null unique check (site_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(site_id) between 4 and 64),
  label text not null default '' check (char_length(label) <= 80),
  domains text[] not null default '{}' check (cardinality(domains) <= 10),
  created_at timestamptz not null default now()
);
create index tracking_sites_client_id_idx on public.tracking_sites (client_id);
-- Lets the CORS preflight find any site that allows a given hostname.
create index tracking_sites_domains_idx on public.tracking_sites using gin (domains);

-- ---------------------------------------------------------------------------
-- Raw events. Written only by the service role (POST /api/track).
-- client_id is copied from the site by a trigger, so RLS can filter directly.
-- ---------------------------------------------------------------------------

create table public.page_events (
  id bigint generated always as identity primary key,
  site_id uuid not null references public.tracking_sites(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  created_at timestamptz not null default now(),
  event text not null check (event in ('page_view', 'step_view', 'form_submit', 'booking')),
  step text check (char_length(step) <= 120),
  path text check (char_length(path) <= 300),
  referrer_host text check (char_length(referrer_host) <= 253),
  utm_source text check (char_length(utm_source) <= 150),
  utm_medium text check (char_length(utm_medium) <= 150),
  utm_campaign text check (char_length(utm_campaign) <= 150),
  utm_content text check (char_length(utm_content) <= 150),
  device text not null check (device in ('mobile', 'desktop')),
  visitor_hash text not null check (char_length(visitor_hash) between 16 and 64)
);
create index page_events_client_created_idx on public.page_events (client_id, created_at);
create index page_events_site_created_idx on public.page_events (site_id, created_at);

create or replace function public.page_events_set_client()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select s.client_id into new.client_id from public.tracking_sites s where s.id = new.site_id;
  if new.client_id is null then
    raise exception 'unknown tracking site' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger page_events_set_client
  before insert on public.page_events
  for each row execute function public.page_events_set_client();

-- ---------------------------------------------------------------------------
-- Daily salt for the visitor hash. Service role only, never exposed via API.
-- ---------------------------------------------------------------------------

create table public.tracking_salts (
  day date primary key,
  salt text not null
);

create or replace function public.tracking_daily_salt()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Europe/Berlin')::date;
  v_salt text;
begin
  -- Yesterday's salt is destroyed as soon as a new day starts.
  delete from public.tracking_salts where day < v_day;
  -- gen_random_uuid() uses a cryptographically strong random source.
  insert into public.tracking_salts (day, salt)
  values (v_day, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  on conflict (day) do nothing;
  select s.salt into v_salt from public.tracking_salts s where s.day = v_day;
  return v_salt;
end;
$$;

revoke execute on function public.tracking_daily_salt() from public, anon, authenticated;
grant execute on function public.tracking_daily_salt() to service_role;
revoke execute on function public.page_events_set_client() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.tracking_sites enable row level security;
alter table public.page_events enable row level security;
alter table public.tracking_salts enable row level security;

revoke all on public.tracking_sites, public.page_events, public.tracking_salts from anon;
revoke all on public.tracking_salts from authenticated;
revoke insert, update on public.page_events from authenticated;

create policy tracking_sites_select on public.tracking_sites
  for select to authenticated
  using ((select public.is_admin()) or client_id = (select public.current_client_id()));

create policy tracking_sites_admin_insert on public.tracking_sites
  for insert to authenticated
  with check ((select public.is_admin()));

create policy tracking_sites_admin_update on public.tracking_sites
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy tracking_sites_admin_delete on public.tracking_sites
  for delete to authenticated
  using ((select public.is_admin()));

create policy page_events_select on public.page_events
  for select to authenticated
  using ((select public.is_admin()) or client_id = (select public.current_client_id()));

create policy page_events_admin_delete on public.page_events
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Funnel stage of an event:
--   0 landing page, 1 form page, 2 form submitted, 3 booking page, 4 booked.
-- Page names come from the landing pages' dataLayer (page_step_view.page_name)
-- or, for plain page views, from the path.
-- ---------------------------------------------------------------------------

create or replace function public.page_stage(p_event text, p_step text, p_path text)
returns smallint
language sql
immutable
set search_path = ''
as $$
  select case
    when p_event = 'booking' then 4
    when p_event = 'form_submit' then 2
    else (
      select case
        when t ~ 'gebucht' then 4
        when t ~ '(termin|buchen|calendly|booking)' then 3
        when t ~ '(anfrage|formular|assessment|kontakt|/form)' then 1
        else 0
      end
      from (select lower(coalesce(nullif(p_step, ''), p_path, '')) as t) x
    )
  end::smallint;
$$;

grant execute on function public.page_stage(text, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Aggregation. A visit is one visitor hash on one Berlin calendar day; it
-- counts once for every stage up to the furthest one it reached. Source,
-- device and A/B variant come from the visit's first event. Rows are additive
-- across all dimensions. SECURITY INVOKER: RLS limits the rows to clients the
-- caller may see.
-- ---------------------------------------------------------------------------

create or replace function public.page_performance(
  p_client_id uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_site_id uuid default null
)
returns table (
  day date,
  source text,
  device text,
  variant text,
  visits bigint,
  form_views bigint,
  form_submits bigint,
  booking_views bigint,
  bookings bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with ev as (
    select
      e.visitor_hash,
      (e.created_at at time zone 'Europe/Berlin')::date as day,
      e.created_at,
      public.page_stage(e.event, e.step, e.path) as stage,
      coalesce(nullif(e.utm_source, ''), e.referrer_host) as source,
      e.device,
      nullif(e.utm_content, '') as variant
    from public.page_events e
    where e.client_id = p_client_id
      and e.created_at >= p_from
      and e.created_at < p_to
      and (p_site_id is null or e.site_id = p_site_id)
  ),
  visits as (
    select
      ev.day,
      (array_agg(ev.source order by ev.created_at, ev.source nulls last))[1] as source,
      (array_agg(ev.device order by ev.created_at))[1] as device,
      (array_agg(ev.variant order by ev.created_at) filter (where ev.variant is not null))[1] as variant,
      max(ev.stage) as stage
    from ev
    group by ev.day, ev.visitor_hash
  )
  select
    v.day,
    v.source,
    v.device,
    v.variant,
    count(*),
    count(*) filter (where v.stage >= 1),
    count(*) filter (where v.stage >= 2),
    count(*) filter (where v.stage >= 3),
    count(*) filter (where v.stage >= 4)
  from visits v
  group by v.day, v.source, v.device, v.variant
  order by v.day;
$$;

revoke execute on function public.page_performance(uuid, timestamptz, timestamptz, uuid) from public, anon;
grant execute on function public.page_performance(uuid, timestamptz, timestamptz, uuid) to authenticated, service_role;
