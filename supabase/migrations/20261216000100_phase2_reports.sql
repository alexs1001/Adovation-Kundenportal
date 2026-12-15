-- Phase 2: reports, status changes from e-mail links, reminder bookkeeping.

-- ---------------------------------------------------------------------------
-- set_lead_status gains an optional note, so changes made via an e-mail link
-- show up as such in the history. The old 3-argument version is replaced.
-- ---------------------------------------------------------------------------

drop function if exists public.set_lead_status(uuid, text, numeric);

create or replace function public.set_lead_status(
  p_lead_id uuid,
  p_status text,
  p_deal_value numeric default null,
  p_note text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_old text;
begin
  select status into v_old from public.leads where id = p_lead_id for update;
  if not found then
    raise exception 'lead not found' using errcode = 'P0002';
  end if;

  if p_status not in ('new', 'contacted', 'appointment', 'won', 'lost', 'invalid') then
    raise exception 'invalid status' using errcode = '22023';
  end if;

  if p_status <> 'won' and p_deal_value is not null then
    raise exception 'deal_value is only allowed for status won' using errcode = '22023';
  end if;

  update public.leads
  set status = p_status,
      deal_value = case when p_status = 'won' then coalesce(p_deal_value, deal_value) else null end,
      closed_at = case
        when p_status in ('won', 'lost') then coalesce(case when v_old in ('won', 'lost') then closed_at end, now())
        else null
      end
  where id = p_lead_id;

  if v_old is distinct from p_status then
    insert into public.lead_events (lead_id, type, from_status, to_status, note, actor)
    values (p_lead_id, 'status_change', v_old, p_status, left(p_note, 500), auth.uid());
  end if;
end;
$$;

revoke execute on function public.set_lead_status(uuid, text, numeric, text) from public, anon;
grant execute on function public.set_lead_status(uuid, text, numeric, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Report per client for a time range (by lead creation date). SECURITY
-- INVOKER: callers only see what RLS lets them see. Test leads excluded.
-- ---------------------------------------------------------------------------

create or replace function public.lead_report(
  p_client_id uuid default null,
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns table (
  client_id uuid,
  total bigint,
  invalid bigint,
  open_new bigint,
  contacted bigint,
  appointments bigint,
  won bigint,
  lost bigint,
  won_value numeric,
  avg_first_response_minutes numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with scoped as (
    select l.*
    from public.leads l
    where not l.is_test
      and (p_client_id is null or l.client_id = p_client_id)
      and (p_from is null or l.created_at >= p_from)
      and (p_to is null or l.created_at < p_to)
  ),
  first_response as (
    select s.id, min(e.created_at) as first_at
    from scoped s
    join public.lead_events e on e.lead_id = s.id
      and e.type = 'status_change' and e.from_status = 'new'
    group by s.id
  )
  select
    s.client_id,
    count(*) filter (where s.status <> 'invalid'),
    count(*) filter (where s.status = 'invalid'),
    count(*) filter (where s.status = 'new'),
    count(*) filter (where s.status in ('contacted', 'appointment', 'won', 'lost')),
    count(*) filter (where s.status in ('appointment', 'won')),
    count(*) filter (where s.status = 'won'),
    count(*) filter (where s.status = 'lost'),
    coalesce(sum(s.deal_value) filter (where s.status = 'won'), 0),
    round(avg(extract(epoch from (f.first_at - s.created_at)) / 60)::numeric, 0)
  from scoped s
  left join first_response f on f.id = s.id
  group by s.client_id;
$$;

revoke execute on function public.lead_report(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.lead_report(uuid, timestamptz, timestamptz) to authenticated, service_role;

-- Leads and won deals per calendar month (Berlin time), newest last.
create or replace function public.lead_monthly(p_client_id uuid default null, p_months integer default 12)
returns table (month date, leads bigint, won bigint, won_value numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  with months as (
    select generate_series(
      date_trunc('month', now() at time zone 'Europe/Berlin') - make_interval(months => greatest(least(p_months, 36), 1) - 1),
      date_trunc('month', now() at time zone 'Europe/Berlin'),
      interval '1 month'
    )::date as month
  )
  select
    m.month,
    count(l.id) filter (where l.status <> 'invalid'),
    count(l.id) filter (where l.status = 'won'),
    coalesce(sum(l.deal_value) filter (where l.status = 'won'), 0)
  from months m
  left join public.leads l
    on date_trunc('month', l.created_at at time zone 'Europe/Berlin')::date = m.month
   and not l.is_test
   and (p_client_id is null or l.client_id = p_client_id)
  group by m.month
  order by m.month;
$$;

revoke execute on function public.lead_monthly(uuid, integer) from public, anon;
grant execute on function public.lead_monthly(uuid, integer) to authenticated, service_role;

-- Reminder lookups: open leads by age.
create index if not exists leads_status_created_idx on public.leads (status, created_at) where not is_test;
