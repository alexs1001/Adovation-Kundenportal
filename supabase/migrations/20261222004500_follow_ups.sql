-- Follow-ups ("Wiedervorlage"): one date per lead for the next step, shown on
-- the "Heute zu tun" page. At most one open follow-up per lead.

alter table public.leads
  add column follow_up_on date,
  add column follow_up_note text,
  add constraint leads_follow_up_note_check check (
    follow_up_note is null or (follow_up_on is not null and char_length(follow_up_note) <= 200)
  );

create index leads_follow_up_idx on public.leads (follow_up_on, client_id) where follow_up_on is not null;

alter table public.lead_events drop constraint lead_events_type_check;
alter table public.lead_events add constraint lead_events_type_check
  check (type in ('status_change', 'note', 'email_sent', 'reminder_sent', 'follow_up'));

-- Clients may now also change the follow-up of their own leads.
create or replace function public.enforce_client_lead_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_allowed constant text[] := array['status', 'deal_value', 'closed_at', 'follow_up_on', 'follow_up_note'];
begin
  -- Only restrict portal users; service role and migrations are unaffected.
  if current_user = 'authenticated' and not public.is_admin() then
    if (to_jsonb(new) - v_allowed) is distinct from (to_jsonb(old) - v_allowed) then
      raise exception 'clients may only change status, deal_value, closed_at and the follow-up'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- A status change settles a follow-up that is due, and closing a lead settles
-- any follow-up. A trigger, so it holds for every way the status can change.
create or replace function public.settle_lead_follow_up()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     and (new.status in ('won', 'lost', 'invalid')
          or new.follow_up_on <= (now() at time zone 'Europe/Berlin')::date) then
    new.follow_up_on := null;
    new.follow_up_note := null;
  end if;
  return new;
end;
$$;

create trigger leads_settle_follow_up
  before update on public.leads
  for each row execute function public.settle_lead_follow_up();

-- Sets, moves or (p_on = null) removes the follow-up and records it in the
-- history. SECURITY INVOKER: RLS and the client-column trigger apply.
create or replace function public.set_lead_follow_up(
  p_lead_id uuid,
  p_on date default null,
  p_note text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_today constant date := (now() at time zone 'Europe/Berlin')::date;
  v_note constant text := case when p_on is not null then nullif(btrim(p_note), '') end;
  v_status text;
  v_old_on date;
  v_old_note text;
begin
  select status, follow_up_on, follow_up_note into v_status, v_old_on, v_old_note
  from public.leads where id = p_lead_id for update;
  if not found then
    raise exception 'lead not found' using errcode = 'P0002';
  end if;

  if p_on < v_today then
    raise exception 'follow-up must not be in the past' using errcode = '22023';
  end if;
  if p_on is not null and v_status in ('won', 'lost', 'invalid') then
    raise exception 'closed leads have no follow-up' using errcode = '22023';
  end if;

  if p_on is not distinct from v_old_on and v_note is not distinct from v_old_note then
    return;
  end if;

  update public.leads set follow_up_on = p_on, follow_up_note = v_note where id = p_lead_id;

  -- Marks this insert for the lead_events policy, see set_lead_status().
  perform set_config('portal.follow_up_lead', p_lead_id::text, true);
  insert into public.lead_events (lead_id, type, note, actor)
  values (
    p_lead_id,
    'follow_up',
    case
      when p_on is not null then
        'Wiedervorlage am ' || to_char(p_on, 'DD.MM.YYYY') || coalesce(': ' || v_note, '')
      when v_old_on <= v_today then 'Wiedervorlage erledigt'
      else 'Wiedervorlage entfernt'
    end,
    auth.uid()
  );
  perform set_config('portal.follow_up_lead', '', true);
end;
$$;

revoke execute on function public.set_lead_follow_up(uuid, date, text) from public, anon;
grant execute on function public.set_lead_follow_up(uuid, date, text) to authenticated, service_role;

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
      or (
        type = 'follow_up'
        and lead_id::text = current_setting('portal.follow_up_lead', true)
      )
    )
  );
