-- Chat between Adovation and each client, with channels per client. See CLAUDE.md
-- section 13 ("Chat").
--
-- Reading follows RLS. Every write to messages, reactions and read marks goes through
-- the functions below, so nobody can write under another name or on the other side.
-- Works together with the app version before it, so it can be applied first.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.chat_channels (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  -- Every client has exactly one, created with the client. It cannot be archived.
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  -- Archived channels stay readable, but nobody can write in them.
  archived_at timestamptz,
  -- Goes up with every change to the messages. Open chats compare it to know when to reload.
  version bigint not null default 0,
  unique (id, client_id),
  check (not is_default or archived_at is null)
);
create unique index chat_channels_client_name_key on public.chat_channels (client_id, lower(name));
create unique index chat_channels_default_key on public.chat_channels (client_id) where is_default;

create table public.chat_messages (
  id uuid primary key,
  channel_id uuid not null,
  client_id uuid not null,
  -- Null once the login is removed. Name and side are kept with the message: clients
  -- cannot read the profiles of the Adovation team.
  author_id uuid references public.profiles(id) on delete set null,
  author_name text not null,
  author_side text not null check (author_side in ('team', 'client')),
  body text not null default '' check (char_length(body) <= 4000),
  reply_to uuid references public.chat_messages(id) on delete set null,
  -- File in the private storage bucket "chat-files" under <channel_id>/<file_key>.
  file_key uuid unique,
  file_name text check (char_length(file_name) between 1 and 200),
  file_type text check (file_type in (
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  )),
  file_size integer check (file_size > 0),
  created_at timestamptz not null,
  edited_at timestamptz,
  -- Deleted messages keep their place without text and file.
  deleted_at timestamptz,
  foreign key (channel_id, client_id) references public.chat_channels (id, client_id) on delete cascade,
  check (num_nonnulls(file_key, file_name, file_type, file_size) in (0, 4)),
  check (deleted_at is not null or file_key is not null or btrim(body) <> '')
);
create index chat_messages_channel_idx on public.chat_messages (channel_id, created_at desc);
create index chat_messages_client_id_idx on public.chat_messages (client_id);
create index chat_messages_author_idx on public.chat_messages (author_id, created_at desc);
create index chat_messages_reply_to_idx on public.chat_messages (reply_to);

create table public.chat_reactions (
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '🎉', '✅', '👀')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);
create index chat_reactions_user_id_idx on public.chat_reactions (user_id);

-- How far a user has read, and when they last got a mail about unread messages.
create table public.chat_reads (
  channel_id uuid not null references public.chat_channels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  side text not null check (side in ('team', 'client')),
  last_read_at timestamptz,
  notified_at timestamptz,
  primary key (channel_id, user_id)
);
create index chat_reads_user_id_idx on public.chat_reads (user_id);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.chat_channels enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reactions enable row level security;
alter table public.chat_reads enable row level security;
revoke all on public.chat_channels, public.chat_messages, public.chat_reactions, public.chat_reads from anon;
revoke insert, update, delete, truncate on public.chat_messages, public.chat_reactions, public.chat_reads
  from authenticated;

create policy chat_channels_select on public.chat_channels
  for select to authenticated
  using ((select public.is_admin()) or client_id = (select public.current_client_id()));
create policy chat_channels_admin_insert on public.chat_channels
  for insert to authenticated with check ((select public.is_admin()));
create policy chat_channels_admin_update on public.chat_channels
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy chat_messages_select on public.chat_messages
  for select to authenticated
  using ((select public.is_admin()) or client_id = (select public.current_client_id()));

create policy chat_reactions_select on public.chat_reactions
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.chat_messages m
      where m.id = message_id and m.client_id = (select public.current_client_id())
    )
  );

create policy chat_reads_select on public.chat_reads
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.chat_channels c
      where c.id = channel_id and c.client_id = (select public.current_client_id())
    )
  );

-- ---------------------------------------------------------------------------
-- Every client starts with one channel.
-- ---------------------------------------------------------------------------

create function public.chat_create_default_channel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.chat_channels (client_id, name, is_default) values (new.id, 'Allgemein', true);
  return null;
end;
$$;
revoke execute on function public.chat_create_default_channel() from public, anon, authenticated;
create trigger clients_chat_default_channel
  after insert on public.clients
  for each row execute function public.chat_create_default_channel();

insert into public.chat_channels (client_id, name, is_default)
select id, 'Allgemein', true from public.clients;

-- ---------------------------------------------------------------------------
-- Writing. SECURITY DEFINER; each function checks that the caller belongs to the channel.
-- ---------------------------------------------------------------------------

-- Side of the caller in a channel, null if they have no access to it.
create function public.chat_side(p_client_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.is_admin() then 'team'
    when p_client_id = public.current_client_id() then 'client'
  end;
$$;
revoke execute on function public.chat_side(uuid) from public, anon;
grant execute on function public.chat_side(uuid) to authenticated, service_role;

-- Locks the channel for writing and counts its version up. The lock puts messages in
-- order: one that becomes visible later also has the later created_at.
create function public.chat_touch_channel(p_channel_id uuid)
returns public.chat_channels
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_channel public.chat_channels;
begin
  select * into v_channel from public.chat_channels where id = p_channel_id;
  if not found or public.chat_side(v_channel.client_id) is null then
    raise exception 'no access to this channel' using errcode = '42501';
  end if;
  update public.chat_channels set version = version + 1
  where id = p_channel_id
  returning * into v_channel;
  if v_channel.archived_at is not null then
    raise exception 'channel is archived' using errcode = '55000';
  end if;
  return v_channel;
end;
$$;
revoke execute on function public.chat_touch_channel(uuid) from public, anon, authenticated;

-- Sends a message. The id comes from the sender, so a repeated attempt does not
-- send twice. Returns false if the message was there already.
create function public.chat_send(
  p_id uuid,
  p_channel_id uuid,
  p_body text,
  p_reply_to uuid default null,
  p_file_key uuid default null,
  p_file_name text default null,
  p_file_type text default null,
  p_file_size integer default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_channel public.chat_channels;
  v_side text;
  v_name text;
  v_now timestamptz;
begin
  v_channel := public.chat_touch_channel(p_channel_id);
  v_side := public.chat_side(v_channel.client_id);

  if exists (
    select 1 from public.chat_messages
    where id = p_id and channel_id = p_channel_id and author_id = v_user
  ) then
    return false;
  end if;
  if (
    select count(*) from public.chat_messages
    where author_id = v_user and created_at > now() - interval '1 minute'
  ) >= 30 then
    raise exception 'too many messages' using errcode = '54000';
  end if;
  if p_reply_to is not null and not exists (
    select 1 from public.chat_messages where id = p_reply_to and channel_id = p_channel_id
  ) then
    raise exception 'reply to a message of another channel' using errcode = '22023';
  end if;

  select left(coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(p.full_name), ''),
    case when v_side = 'team' then 'Adovation' else c.name end
  ), 80)
  into v_name
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.clients c on c.id = v_channel.client_id
  where p.id = v_user;

  v_now := clock_timestamp();
  insert into public.chat_messages (
    id, channel_id, client_id, author_id, author_name, author_side, body, reply_to,
    file_key, file_name, file_type, file_size, created_at
  ) values (
    p_id, p_channel_id, v_channel.client_id, v_user, v_name, v_side, btrim(coalesce(p_body, ''), E' \n\r\t'), p_reply_to,
    p_file_key, p_file_name, p_file_type, p_file_size, v_now
  );
  -- Whoever answers has seen what came before.
  insert into public.chat_reads (channel_id, user_id, side, last_read_at)
  values (p_channel_id, v_user, v_side, v_now)
  on conflict (channel_id, user_id) do update set last_read_at = excluded.last_read_at, side = excluded.side;
  return true;
end;
$$;

-- Changes the text of an own message.
create function public.chat_edit(p_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message public.chat_messages;
begin
  select * into v_message from public.chat_messages
  where id = p_id and author_id = auth.uid() and deleted_at is null;
  if not found then
    raise exception 'not your message' using errcode = '42501';
  end if;
  perform public.chat_touch_channel(v_message.channel_id);
  update public.chat_messages
  set body = btrim(coalesce(p_body, ''), E' \n\r\t'), edited_at = now()
  where id = p_id and deleted_at is null;
end;
$$;

-- Deletes an own message; admins can delete any. Returns the key of its file, which
-- the app then removes from the storage.
create function public.chat_delete(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message public.chat_messages;
begin
  select * into v_message from public.chat_messages
  where id = p_id and (author_id = auth.uid() or public.is_admin()) and deleted_at is null;
  if not found then
    raise exception 'not your message' using errcode = '42501';
  end if;
  perform public.chat_touch_channel(v_message.channel_id);
  delete from public.chat_reactions where message_id = p_id;
  update public.chat_messages
  set body = '', file_key = null, file_name = null, file_type = null, file_size = null, deleted_at = now()
  where id = p_id;
  return v_message.file_key;
end;
$$;

-- Adds the caller's reaction or takes it back.
create function public.chat_react(p_message_id uuid, p_emoji text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_channel_id uuid;
begin
  select channel_id into v_channel_id from public.chat_messages
  where id = p_message_id and deleted_at is null;
  -- Checks the access as well; without a message there is no channel and it fails.
  perform public.chat_touch_channel(v_channel_id);
  delete from public.chat_reactions
  where message_id = p_message_id and user_id = auth.uid() and emoji = p_emoji;
  if not found then
    insert into public.chat_reactions (message_id, user_id, emoji) values (p_message_id, auth.uid(), p_emoji);
  end if;
end;
$$;

-- Marks everything up to a message as read. Never goes back.
create function public.chat_mark_read(p_channel_id uuid, p_until timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_side text;
begin
  select public.chat_side(client_id) into v_side from public.chat_channels where id = p_channel_id;
  if v_side is null then
    raise exception 'no access to this channel' using errcode = '42501';
  end if;
  insert into public.chat_reads (channel_id, user_id, side, last_read_at)
  values (p_channel_id, auth.uid(), v_side, least(p_until, clock_timestamp()))
  on conflict (channel_id, user_id) do update
  set last_read_at = greatest(chat_reads.last_read_at, excluded.last_read_at), side = excluded.side;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reading. SECURITY INVOKER: RLS decides which channels appear.
-- ---------------------------------------------------------------------------

-- All channels of the caller with the last message and the number of unread ones.
-- Nothing from before the login existed counts as unread.
create function public.chat_overview()
returns table (
  channel_id uuid,
  client_id uuid,
  client_name text,
  name text,
  is_default boolean,
  archived boolean,
  version bigint,
  last_at timestamptz,
  last_body text,
  last_author text,
  last_side text,
  last_file text,
  unread bigint,
  own_read_at timestamptz,
  other_read_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  with me as (
    select p.id, p.created_at, case when p.role = 'admin' then 'team' else 'client' end as side
    from public.profiles p where p.id = (select auth.uid())
  )
  select
    c.id, c.client_id, cl.name, c.name, c.is_default, c.archived_at is not null, c.version,
    l.created_at, l.body, l.author_name, l.author_side, l.file_name,
    (
      select count(*) from public.chat_messages m
      where m.channel_id = c.id
        and m.created_at > coalesce(r.last_read_at, me.created_at)
        and m.author_id is distinct from me.id
        and m.deleted_at is null
    ),
    coalesce(r.last_read_at, me.created_at),
    (select max(o.last_read_at) from public.chat_reads o where o.channel_id = c.id and o.side <> me.side)
  from me
  cross join public.chat_channels c
  join public.clients cl on cl.id = c.client_id
  left join public.chat_reads r on r.channel_id = c.id and r.user_id = me.id
  left join lateral (
    select m.* from public.chat_messages m
    where m.channel_id = c.id and m.deleted_at is null
    order by m.created_at desc
    limit 1
  ) l on true;
$$;

revoke execute on function
  public.chat_send(uuid, uuid, text, uuid, uuid, text, text, integer),
  public.chat_edit(uuid, text),
  public.chat_delete(uuid),
  public.chat_react(uuid, text),
  public.chat_mark_read(uuid, timestamptz),
  public.chat_overview()
from public, anon;
grant execute on function
  public.chat_send(uuid, uuid, text, uuid, uuid, text, text, integer),
  public.chat_edit(uuid, text),
  public.chat_delete(uuid),
  public.chat_react(uuid, text),
  public.chat_mark_read(uuid, timestamptz),
  public.chat_overview()
to authenticated;

-- ---------------------------------------------------------------------------
-- Mails about unread messages (service role only). Returns who should get one for
-- this message and notes it: people on the other side who have not read it. One mail
-- until they have read the channel again, at most one more per day.
-- ---------------------------------------------------------------------------

create function public.chat_claim_notifications(p_message_id uuid)
returns table (user_id uuid, email text)
language sql
security definer
set search_path = ''
as $$
  with target as (
    select p.id, u.email::text as email, m.channel_id,
           case when p.role = 'admin' then 'team' else 'client' end as side
    from public.chat_messages m
    join public.profiles p on case m.author_side
      when 'team' then p.role = 'client' and p.client_id = m.client_id
      else p.role = 'admin'
    end
    join auth.users u on u.id = p.id
    left join public.chat_reads r on r.channel_id = m.channel_id and r.user_id = p.id
    where m.id = p_message_id
      and m.deleted_at is null
      and u.email is not null
      and coalesce(r.last_read_at, p.created_at) < m.created_at
  ),
  claimed as (
    insert into public.chat_reads as r (channel_id, user_id, side, notified_at)
    select t.channel_id, t.id, t.side, now() from target t
    on conflict (channel_id, user_id) do update set notified_at = excluded.notified_at
    where r.notified_at is null
       or r.notified_at <= r.last_read_at
       or r.notified_at < now() - interval '1 day'
    returning r.user_id
  )
  select t.id, t.email from target t join claimed c on c.user_id = t.id;
$$;
revoke execute on function public.chat_claim_notifications(uuid) from public, anon, authenticated;
grant execute on function public.chat_claim_notifications(uuid) to service_role;
