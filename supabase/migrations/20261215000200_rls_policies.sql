-- Row Level Security. See CLAUDE.md section 4 ("Row Level Security").
--
-- Model:
--   admin  -> everything (leads: select/update/delete; insert only via service role)
--   client -> own clients row (read), own leads (select/update of status,
--             deal_value, closed_at only), lead_events of visible leads
--   anon   -> nothing
-- Lead ingestion (POST /api/leads) uses the service role key, which bypasses RLS.

-- ---------------------------------------------------------------------------
-- Helper functions. SECURITY DEFINER so they can read profiles without
-- recursing into the profiles policies.
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

create or replace function public.current_client_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.client_id from public.profiles p
  where p.id = (select auth.uid()) and p.role = 'client';
$$;

revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.current_client_id() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.current_client_id() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere.
-- ---------------------------------------------------------------------------

alter table public.clients enable row level security;
alter table public.api_keys enable row level security;
alter table public.profiles enable row level security;
alter table public.leads enable row level security;
alter table public.lead_events enable row level security;

-- Anonymous users get no table access at all.
revoke all on public.clients, public.api_keys, public.profiles, public.leads, public.lead_events from anon;

-- ---------------------------------------------------------------------------
-- clients: admins manage, clients read their own row.
-- ---------------------------------------------------------------------------

create policy clients_select on public.clients
  for select to authenticated
  using ((select public.is_admin()) or id = (select public.current_client_id()));

create policy clients_admin_insert on public.clients
  for insert to authenticated
  with check ((select public.is_admin()));

create policy clients_admin_update on public.clients
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy clients_admin_delete on public.clients
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- api_keys: admins only. Never readable by clients.
-- ---------------------------------------------------------------------------

create policy api_keys_admin_all on public.api_keys
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- profiles: own row readable, admins manage all. Users cannot change their
-- own role or client assignment.
-- ---------------------------------------------------------------------------

create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy profiles_admin_insert on public.profiles
  for insert to authenticated
  with check ((select public.is_admin()));

create policy profiles_admin_update on public.profiles
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy profiles_admin_delete on public.profiles
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- leads: admins see all, clients their own. No insert for users (ingestion
-- runs with the service role). Only admins may delete (deletion concept).
-- ---------------------------------------------------------------------------

create policy leads_select on public.leads
  for select to authenticated
  using ((select public.is_admin()) or client_id = (select public.current_client_id()));

create policy leads_update on public.leads
  for update to authenticated
  using ((select public.is_admin()) or client_id = (select public.current_client_id()))
  with check ((select public.is_admin()) or client_id = (select public.current_client_id()));

create policy leads_admin_delete on public.leads
  for delete to authenticated
  using ((select public.is_admin()));

-- Clients may only change status, deal_value and closed_at.
create or replace function public.enforce_client_lead_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Only restrict portal users; service role and migrations are unaffected.
  if current_user = 'authenticated' and not public.is_admin() then
    if (to_jsonb(new) - array['status', 'deal_value', 'closed_at'])
       is distinct from (to_jsonb(old) - array['status', 'deal_value', 'closed_at']) then
      raise exception 'clients may only change status, deal_value and closed_at'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger leads_enforce_client_update
  before update on public.leads
  for each row execute function public.enforce_client_lead_update();

-- ---------------------------------------------------------------------------
-- lead_events: readable/insertable when the lead is visible. Append-only for
-- users (no update/delete) so the history cannot be rewritten. Users can only
-- write events in their own name.
-- ---------------------------------------------------------------------------

create policy lead_events_select on public.lead_events
  for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id));

create policy lead_events_insert on public.lead_events
  for insert to authenticated
  with check (
    actor = (select auth.uid())
    and type in ('status_change', 'note')
    and exists (select 1 from public.leads l where l.id = lead_id)
  );

create policy lead_events_admin_delete on public.lead_events
  for delete to authenticated
  using ((select public.is_admin()));
