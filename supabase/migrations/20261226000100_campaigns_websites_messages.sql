-- Campaigns with landing pages, websites as a separate area, and messages from
-- Adovation to clients. See CLAUDE.md section 13 ("Kampagnen, Website, Nachrichten").
--
-- Works together with the app version before it: the old columns and function
-- arguments stay valid, so this can be applied before the new version is deployed.

-- ---------------------------------------------------------------------------
-- What a client has booked. Replaces show_performance, which covered both and is
-- no longer read by the app.
-- ---------------------------------------------------------------------------

alter table public.clients
  add column show_campaigns boolean not null default false,
  add column show_website boolean not null default false;
update public.clients set show_campaigns = show_performance, show_website = show_performance;
comment on column public.clients.show_performance is 'Unused since 2026-12-26, see show_campaigns and show_website.';

-- ---------------------------------------------------------------------------
-- Campaigns: a name chosen by Adovation, holding one or more landing pages.
-- ---------------------------------------------------------------------------

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  -- Ended campaigns keep their figures.
  ended_at timestamptz,
  unique (id, client_id)
);
create index campaigns_client_id_idx on public.campaigns (client_id, created_at);

-- ---------------------------------------------------------------------------
-- A tracked site is either a landing page of a campaign or a website. Sites that
-- exist already become websites. path is the start of the paths that belong to a
-- landing page living under the address of a website ("/" = the whole domain).
-- ---------------------------------------------------------------------------

alter table public.tracking_sites
  add column kind text not null default 'website' check (kind in ('landing_page', 'website')),
  add column campaign_id uuid,
  add column path text not null default '/' check (path ~ '^/' and char_length(path) <= 300),
  add constraint tracking_sites_id_client_id_key unique (id, client_id),
  -- Same client on both sides; a campaign with landing pages cannot be deleted.
  add constraint tracking_sites_campaign_fkey
    foreign key (campaign_id, client_id) references public.campaigns (id, client_id),
  add constraint tracking_sites_kind_campaign_check check ((kind = 'landing_page') = (campaign_id is not null));
create index tracking_sites_campaign_id_idx on public.tracking_sites (campaign_id);

-- ---------------------------------------------------------------------------
-- The key of a landing page belongs to its site, and so do the leads sent with
-- it. Deleting a site keeps both, only without the link.
-- ---------------------------------------------------------------------------

alter table public.api_keys
  add column site_id uuid,
  add constraint api_keys_site_fkey foreign key (site_id, client_id)
    references public.tracking_sites (id, client_id) on delete set null (site_id);
create index api_keys_site_id_idx on public.api_keys (site_id);

alter table public.leads
  add column site_id uuid,
  add constraint leads_site_fkey foreign key (site_id, client_id)
    references public.tracking_sites (id, client_id) on delete set null (site_id);
create index leads_site_id_idx on public.leads (site_id, created_at);

-- Existing data: where a client has exactly one site and one key ever, they belong together.
with single as (
  select s.client_id, min(s.id::text)::uuid as site_id
  from public.tracking_sites s
  group by s.client_id
  having count(*) = 1
    and (select count(*) from public.api_keys k where k.client_id = s.client_id) = 1
),
keys as (
  update public.api_keys k set site_id = single.site_id
  from single where k.client_id = single.client_id
)
update public.leads l set site_id = single.site_id
from single where l.client_id = single.client_id;

-- ---------------------------------------------------------------------------
-- RLS. Names of campaigns and sites are readable for the client's own users, they
-- say where a lead came from. Visits only for the areas the client has booked.
-- ---------------------------------------------------------------------------

alter table public.campaigns enable row level security;
revoke all on public.campaigns from anon;

create policy campaigns_select on public.campaigns
  for select to authenticated
  using ((select public.is_admin()) or client_id = (select public.current_client_id()));
create policy campaigns_admin_insert on public.campaigns
  for insert to authenticated with check ((select public.is_admin()));
create policy campaigns_admin_update on public.campaigns
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy campaigns_admin_delete on public.campaigns
  for delete to authenticated using ((select public.is_admin()));

drop policy tracking_sites_select on public.tracking_sites;
create policy tracking_sites_select on public.tracking_sites
  for select to authenticated
  using ((select public.is_admin()) or client_id = (select public.current_client_id()));

-- Sites whose visits the calling client user may see.
create or replace function public.current_client_measured_sites()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.tracking_sites s
  join public.clients c on c.id = s.client_id
  where c.id = public.current_client_id()
    and case s.kind when 'landing_page' then c.show_campaigns else c.show_website end;
$$;
revoke execute on function public.current_client_measured_sites() from public, anon;
grant execute on function public.current_client_measured_sites() to authenticated, service_role;

drop policy page_events_select on public.page_events;
create policy page_events_select on public.page_events
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      client_id = (select public.current_client_id())
      and site_id in (select public.current_client_measured_sites())
    )
  );
drop function public.current_client_shows_performance();

-- ---------------------------------------------------------------------------
-- page_performance() and page_funnel_steps() get p_site_ids, so a campaign or all
-- websites can be counted together. Otherwise unchanged; new arguments mean a new
-- function, hence drop and create.
-- ---------------------------------------------------------------------------

drop function public.page_performance(uuid, timestamptz, timestamptz, uuid);
drop function public.page_funnel_steps(uuid, timestamptz, timestamptz, uuid);

create function public.page_performance(
  p_client_id uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_site_id uuid default null,
  p_site_ids uuid[] default null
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
      and (p_site_ids is null or e.site_id = any (p_site_ids))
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
revoke execute on function public.page_performance(uuid, timestamptz, timestamptz, uuid, uuid[]) from public, anon;
grant execute on function public.page_performance(uuid, timestamptz, timestamptz, uuid, uuid[]) to authenticated, service_role;

create function public.page_funnel_steps(
  p_client_id uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_site_id uuid default null,
  p_site_ids uuid[] default null
)
returns table (
  step text,
  kind text,
  source text,
  device text,
  variant text,
  visits bigint,
  ended bigint,
  position_sum bigint,
  time_sum numeric,
  time_count bigint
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
      e.event,
      e.step,
      e.path,
      coalesce(nullif(e.utm_source, ''), e.referrer_host) as source,
      e.device,
      nullif(e.utm_content, '') as variant
    from public.page_events e
    where e.client_id = p_client_id
      and e.created_at >= p_from
      and e.created_at < p_to
      and (p_site_id is null or e.site_id = p_site_id)
      and (p_site_ids is null or e.site_id = any (p_site_ids))
  ),
  visit_meta as (
    select
      ev.day,
      ev.visitor_hash,
      (array_agg(ev.source order by ev.created_at, ev.source nulls last))[1] as source,
      (array_agg(ev.device order by ev.created_at))[1] as device,
      (array_agg(ev.variant order by ev.created_at) filter (where ev.variant is not null))[1] as variant,
      bool_or(ev.event = 'step_view') as has_steps
    from ev
    group by ev.day, ev.visitor_hash
  ),
  steps as (
    select
      ev.day,
      ev.visitor_hash,
      case ev.event
        when 'form_submit' then 'Formular abgeschickt'
        when 'booking' then 'Termin gebucht'
        else left(coalesce(nullif(ev.step, ''), nullif(ev.path, ''), '/'), 120)
      end as step,
      case when ev.event in ('form_submit', 'booking') then ev.event else 'page' end as kind,
      min(ev.created_at) as first_at
    from ev
    join visit_meta m on m.day = ev.day and m.visitor_hash = ev.visitor_hash
    where ev.event <> 'page_view' or not m.has_steps
    group by 1, 2, 3, 4
  ),
  ordered as (
    select
      s.*,
      row_number() over w as pos,
      lead(s.first_at) over w as next_at
    from steps s
    window w as (partition by s.day, s.visitor_hash order by s.first_at, s.kind, s.step)
  )
  select
    o.step,
    o.kind,
    m.source,
    m.device,
    m.variant,
    count(*),
    count(*) filter (where o.next_at is null),
    sum(o.pos)::bigint,
    coalesce(
      sum(extract(epoch from o.next_at - o.first_at))
        filter (where o.next_at is not null and o.next_at - o.first_at <= interval '30 minutes'),
      0
    ),
    count(*) filter (where o.next_at is not null and o.next_at - o.first_at <= interval '30 minutes')
  from ordered o
  join visit_meta m on m.day = o.day and m.visitor_hash = o.visitor_hash
  group by o.step, o.kind, m.source, m.device, m.variant;
$$;
revoke execute on function public.page_funnel_steps(uuid, timestamptz, timestamptz, uuid, uuid[]) from public, anon;
grant execute on function public.page_funnel_steps(uuid, timestamptz, timestamptz, uuid, uuid[]) to authenticated, service_role;

-- Pages of websites: visitors (once per day) and views per path. SECURITY INVOKER.
create or replace function public.site_pages(p_site_ids uuid[], p_from timestamptz, p_to timestamptz)
returns table (path text, visitors bigint, views bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    coalesce(e.path, '/'),
    count(distinct (e.visitor_hash, (e.created_at at time zone 'Europe/Berlin')::date)),
    count(*)
  from public.page_events e
  where e.site_id = any (p_site_ids)
    and e.event = 'page_view'
    and e.created_at >= p_from
    and e.created_at < p_to
  group by 1
  order by 2 desc, 3 desc, 1;
$$;
revoke execute on function public.site_pages(uuid[], timestamptz, timestamptz) from public, anon;
grant execute on function public.site_pages(uuid[], timestamptz, timestamptz) to authenticated, service_role;

-- What became of the leads per site, by arrival in [from, to). Without test leads
-- and spam. SECURITY INVOKER.
create or replace function public.site_lead_summary(p_client_id uuid, p_from timestamptz, p_to timestamptz)
returns table (site_id uuid, leads bigint, contacted bigint, won bigint, won_value numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    l.site_id,
    count(*),
    count(*) filter (where l.status <> 'new'),
    count(*) filter (where l.status = 'won'),
    coalesce(sum(l.deal_value) filter (where l.status = 'won'), 0)
  from public.leads l
  where l.client_id = p_client_id
    and l.site_id is not null
    and not l.is_test
    and l.status <> 'invalid'
    and l.created_at >= p_from
    and l.created_at < p_to
  group by l.site_id;
$$;
revoke execute on function public.site_lead_summary(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.site_lead_summary(uuid, timestamptz, timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Messages from Adovation to clients. Recipients are fixed when sending, so a
-- client added later does not find old announcements.
-- ---------------------------------------------------------------------------

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  link_label text check (char_length(btrim(link_label)) between 1 and 40),
  link_url text check (link_url ~ '^https://' and char_length(link_url) <= 500),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  check ((link_label is null) = (link_url is null))
);
create index messages_created_at_idx on public.messages (created_at desc);
create index messages_created_by_idx on public.messages (created_by);

create table public.message_recipients (
  message_id uuid not null references public.messages(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  primary key (message_id, client_id)
);
create index message_recipients_client_id_idx on public.message_recipients (client_id);

create table public.message_reads (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index message_reads_user_id_idx on public.message_reads (user_id);

alter table public.messages enable row level security;
alter table public.message_recipients enable row level security;
alter table public.message_reads enable row level security;
revoke all on public.messages, public.message_recipients, public.message_reads from anon;

create policy message_recipients_select on public.message_recipients
  for select to authenticated
  using ((select public.is_admin()) or client_id = (select public.current_client_id()));
create policy message_recipients_admin_insert on public.message_recipients
  for insert to authenticated with check ((select public.is_admin()));

-- Withdrawn messages disappear for clients.
create policy messages_select on public.messages
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      withdrawn_at is null
      and id in (
        select r.message_id from public.message_recipients r
        where r.client_id = (select public.current_client_id())
      )
    )
  );
create policy messages_admin_insert on public.messages
  for insert to authenticated with check ((select public.is_admin()) and created_by = (select auth.uid()));
create policy messages_admin_update on public.messages
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy message_reads_select on public.message_reads
  for select to authenticated
  using ((select public.is_admin()) or user_id = (select auth.uid()));
-- Users confirm only for themselves and only messages they can see.
create policy message_reads_insert on public.message_reads
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.messages m where m.id = message_id)
  );

-- Sends to the given clients, or to all active ones if p_client_ids is null.
-- SECURITY INVOKER: the policies above only let admins insert.
create or replace function public.send_message(
  p_title text,
  p_body text,
  p_link_label text default null,
  p_link_url text default null,
  p_client_ids uuid[] default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.messages (title, body, link_label, link_url, created_by)
  values (btrim(p_title), btrim(p_body), p_link_label, p_link_url, (select auth.uid()))
  returning id into v_id;

  insert into public.message_recipients (message_id, client_id)
  select v_id, c.id from public.clients c
  where case when p_client_ids is null then c.active else c.id = any (p_client_ids) end;
  if not found then
    raise exception 'message has no recipients' using errcode = '22023';
  end if;
  return v_id;
end;
$$;
revoke execute on function public.send_message(text, text, text, text, uuid[]) from public, anon;
grant execute on function public.send_message(text, text, text, text, uuid[]) to authenticated, service_role;
