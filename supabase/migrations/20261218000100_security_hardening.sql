-- Security hardening (audit 2026-12-18).
--
-- 1. Protected accounts: the owner's login can never be deleted, demoted,
--    banned or soft-deleted, not by other admins, not by the app's service
--    role and not through Supabase Auth's admin API. Enforced with triggers
--    on public.profiles and auth.users, so it holds for every database role.
--    Only someone with direct SQL access as `postgres` (Supabase dashboard)
--    can lift it, by deleting the row from public.protected_accounts.
-- 2. Lead history: portal users can no longer write `status_change` events
--    by hand; those come only from set_lead_status().

-- ---------------------------------------------------------------------------
-- 1. Protected accounts
-- ---------------------------------------------------------------------------

create table public.protected_accounts (
  email text primary key check (email = lower(email)),
  note text,
  created_at timestamptz not null default now()
);

alter table public.protected_accounts enable row level security;
-- No policies and no grants: not readable or writable through the API, not even with the service role.
revoke all on public.protected_accounts from public, anon, authenticated, service_role;

insert into public.protected_accounts (email, note)
values ('alexander.leon.schmidt@gmail.com', 'Inhaber Adovation, Admin-Zugang darf nie entfernt werden');

create or replace function public.is_protected_account(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.protected_accounts pa on pa.email = lower(u.email)
    where u.id = p_user_id
  );
$$;

-- The app asks with the service role (to hide the "remove" button); users cannot probe it.
revoke execute on function public.is_protected_account(uuid) from public, anon, authenticated;
grant execute on function public.is_protected_account(uuid) to service_role;

-- profiles: a protected account stays an admin and cannot be deleted.
create or replace function public.guard_protected_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if public.is_protected_account(old.id) then
      raise exception 'protected account cannot be removed' using errcode = '42501';
    end if;
    return old;
  end if;

  if public.is_protected_account(old.id) and (new.id <> old.id or new.role <> 'admin') then
    raise exception 'protected account must stay an admin' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_protected_profile() from public, anon, authenticated;

create trigger profiles_guard_protected
  before update or delete on public.profiles
  for each row execute function public.guard_protected_profile();

-- auth.users: no delete, ban, soft delete or e-mail change for a protected account.
-- This also stops auth.admin.deleteUser() / updateUserById({ ban_duration }) from the app.
create or replace function public.guard_protected_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.protected_accounts pa where pa.email = lower(old.email)) then
      raise exception 'protected account cannot be deleted' using errcode = '42501';
    end if;
    return old;
  end if;

  if exists (select 1 from public.protected_accounts pa where pa.email = lower(old.email)) then
    if lower(new.email) is distinct from lower(old.email)
       or (new.banned_until is not null and new.banned_until > now()
           and new.banned_until is distinct from old.banned_until)
       or (new.deleted_at is not null and old.deleted_at is null) then
      raise exception 'protected account cannot be locked, deleted or renamed' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_protected_auth_user() from public, anon, authenticated;

create trigger guard_protected_auth_user
  before update or delete on auth.users
  for each row execute function public.guard_protected_auth_user();

-- ---------------------------------------------------------------------------
-- 2. status_change events only via set_lead_status()
-- ---------------------------------------------------------------------------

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
    -- Marks this insert for the lead_events policy. API users cannot set
    -- custom settings themselves (PostgREST only sets request.*).
    perform set_config('portal.status_change_lead', p_lead_id::text, true);
    insert into public.lead_events (lead_id, type, from_status, to_status, note, actor)
    values (p_lead_id, 'status_change', v_old, p_status, left(p_note, 500), auth.uid());
    perform set_config('portal.status_change_lead', '', true);
  end if;
end;
$$;

revoke execute on function public.set_lead_status(uuid, text, numeric, text) from public, anon;
grant execute on function public.set_lead_status(uuid, text, numeric, text) to authenticated, service_role;

drop policy lead_events_insert on public.lead_events;

create policy lead_events_insert on public.lead_events
  for insert to authenticated
  with check (
    actor = (select auth.uid())
    and exists (select 1 from public.leads l where l.id = lead_id)
    and (
      type = 'note'
      or (
        type = 'status_change'
        and lead_id::text = current_setting('portal.status_change_lead', true)
      )
    )
  );
