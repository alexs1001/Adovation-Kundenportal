-- Phase 1: database functions used by the portal and the lead API.

-- ---------------------------------------------------------------------------
-- Rate limiting (fixed window). Used by POST /api/leads and the login form.
-- Only the service role may call it; keys are hashed by the caller, so no
-- IP addresses or e-mail addresses are stored in plain text.
-- ---------------------------------------------------------------------------

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;

  -- Occasionally drop expired windows so the table stays small.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;

  return v_hits <= p_limit;
end;
$$;

revoke execute on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Status change with history entry, atomically. SECURITY INVOKER: RLS and the
-- client-column trigger apply exactly as for a direct update.
-- ---------------------------------------------------------------------------

create or replace function public.set_lead_status(p_lead_id uuid, p_status text, p_deal_value numeric default null)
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
    insert into public.lead_events (lead_id, type, from_status, to_status, actor)
    values (p_lead_id, 'status_change', v_old, p_status, auth.uid());
  end if;
end;
$$;

revoke execute on function public.set_lead_status(uuid, text, numeric) from public, anon;
grant execute on function public.set_lead_status(uuid, text, numeric) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Key figures per client. SECURITY INVOKER, so every caller only sees the
-- numbers for leads RLS lets them see. Test leads are excluded.
-- ---------------------------------------------------------------------------

create or replace function public.lead_stats(p_client_id uuid default null)
returns table (
  client_id uuid,
  total bigint,
  new_count bigint,
  this_month bigint,
  contacted bigint,
  won bigint,
  won_value numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    l.client_id,
    count(*) filter (where l.status <> 'invalid') as total,
    count(*) filter (where l.status = 'new') as new_count,
    count(*) filter (
      where l.status <> 'invalid'
        and l.created_at >= date_trunc('month', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin'
    ) as this_month,
    count(*) filter (where l.status in ('contacted', 'appointment', 'won', 'lost')) as contacted,
    count(*) filter (where l.status = 'won') as won,
    coalesce(sum(l.deal_value) filter (where l.status = 'won'), 0) as won_value
  from public.leads l
  where not l.is_test
    and (p_client_id is null or l.client_id = p_client_id)
  group by l.client_id;
$$;

revoke execute on function public.lead_stats(uuid) from public, anon;
grant execute on function public.lead_stats(uuid) to authenticated, service_role;

-- Track when a landing page key was last used (shown in the admin view).
alter table public.api_keys add column last_used_at timestamptz;
