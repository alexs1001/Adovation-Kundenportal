-- Push notifications for new leads: one row per phone or computer on which a
-- user switched them on. See CLAUDE.md section 13 ("Push aufs Handy").
--
-- Users see and remove only their own devices. Rows are written through
-- save_push_subscription(); sending happens with the service role.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 80 and 100),
  auth text not null check (char_length(auth) between 16 and 40),
  device text not null default '' check (char_length(device) <= 60),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id, created_at);

alter table public.push_subscriptions enable row level security;

revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;

create policy push_subscriptions_select on public.push_subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy push_subscriptions_delete on public.push_subscriptions
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Registers the caller's device. Security definer because the same device may
-- have belonged to another login before: the endpoint (an unguessable address
-- only this browser knows) then moves to the caller. Keeps the 10 newest devices.
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_device text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null or not exists (select 1 from public.profiles p where p.id = v_user) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  insert into public.push_subscriptions as s (user_id, endpoint, p256dh, auth, device)
  values (v_user, p_endpoint, p_p256dh, p_auth, left(coalesce(p_device, ''), 60))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        device = excluded.device, created_at = clock_timestamp()
  returning s.id into v_id;

  delete from public.push_subscriptions d
  where d.user_id = v_user
    and d.id <> v_id
    and d.id not in (
      select k.id from public.push_subscriptions k
      where k.user_id = v_user and k.id <> v_id
      order by k.created_at desc
      limit 9
    );

  return v_id;
end;
$$;

revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
