-- Initial schema for the Adovation customer portal.
-- See CLAUDE.md section 4 for the data model.

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  notification_emails text[] not null default '{}',  -- recipients of lead notification mails
  field_config jsonb not null default '[]' check (jsonb_typeof(field_config) = 'array'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Landing page API keys. Only the SHA-256 hash is stored, never the plain key.
create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  key_hash text unique not null,
  key_prefix text not null,
  label text,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index api_keys_client_id_idx on public.api_keys (client_id);

-- Portal users, 1:1 with auth.users.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'client')),
  client_id uuid references public.clients(id),
  full_name text,
  created_at timestamptz not null default now(),
  constraint profiles_client_required check ((role = 'admin') or (client_id is not null))
);
create index profiles_client_id_idx on public.profiles (client_id);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id),
  created_at timestamptz not null default now(),
  name text,
  phone text,
  email text,
  postal_code text,
  fields jsonb not null default '{}' check (jsonb_typeof(fields) = 'object'),
  status text not null default 'new'
    check (status in ('new', 'contacted', 'appointment', 'won', 'lost', 'invalid')),
  deal_value numeric(12, 2) check (deal_value is null or deal_value >= 0),
  closed_at timestamptz,
  -- origin / attribution
  landing_page text,
  campaign text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_term text,
  utm_content text,
  gclid text,
  external_id text,
  is_test boolean not null default false,
  unique (client_id, external_id)
);
create index leads_client_created_idx on public.leads (client_id, created_at desc);
create index leads_client_status_idx on public.leads (client_id, status);

-- History: status changes, notes, sent mails.
create table public.lead_events (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  type text not null check (type in ('status_change', 'note', 'email_sent', 'reminder_sent')),
  from_status text,
  to_status text,
  note text,
  actor uuid references public.profiles(id) on delete set null,  -- null = system
  created_at timestamptz not null default now()
);
create index lead_events_lead_created_idx on public.lead_events (lead_id, created_at);
create index lead_events_actor_idx on public.lead_events (actor);
