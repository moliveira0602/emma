create extension if not exists pgcrypto;
create extension if not exists btree_gist;
create extension if not exists pg_trgm;
create extension if not exists unaccent;

-- imutável, para poder ser usada em índices e colunas geradas
create or replace function f_unaccent(text) returns text language sql immutable strict parallel safe
  as $$ select public.unaccent('public.unaccent'::regdictionary, $1) $$;

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sector text not null default 'advocacia',
  timezone text not null default 'Europe/Lisbon',
  autonomy_level int not null default 2 check (autonomy_level between 1 and 3),
  action_overrides jsonb not null default '{}',
  store_transcripts boolean not null default true,
  retention_days int not null default 365 check (retention_days > 0),
  created_at timestamptz not null default now()
);
create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table roles (key text primary key, label text not null);
insert into roles values ('owner','Proprietário'),('admin','Administrador'),('member','Colaborador');
create table memberships (
  user_id uuid not null references users on delete cascade,
  organization_id uuid not null references organizations on delete cascade,
  role text not null references roles,
  primary key (user_id, organization_id)
);
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  organization_id uuid not null references organizations on delete cascade,
  expires_at timestamptz not null
);

create table professionals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  name text not null,
  role_title text not null default '',
  areas text[] not null default '{}',
  phone_e164 text,
  email text,
  active boolean not null default true
);
create table services (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  name text not null,
  description text not null default '',
  duration_min int not null default 60 check (duration_min between 5 and 480),
  modes text[] not null default '{presencial,telefone,video}',
  keywords text[] not null default '{}',
  active boolean not null default true,
  unique (organization_id, name)
);
create table business_hours (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  professional_id uuid references professionals on delete cascade,
  weekday int not null check (weekday between 1 and 7),
  start_min int not null check (start_min between 0 and 1439),
  end_min int not null check (end_min between 1 and 1440),
  check (end_min > start_min)
);
create table calendars (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  professional_id uuid references professionals on delete cascade,
  provider text not null default 'internal' check (provider in ('internal','google','microsoft','caldav')),
  external_id text,
  slot_buffer_min int not null default 0
);
create table calendar_blocks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  professional_id uuid references professionals on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text not null default '',
  check (ends_at > starts_at)
);

create table assistants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references organizations on delete cascade,
  name text not null default 'Emma',
  voice text not null default 'marin',
  language text not null default 'pt-PT',
  secondary_languages text[] not null default '{en}',
  formality text not null default 'formal' check (formality in ('formal','neutro','informal')),
  speed numeric not null default 1.0 check (speed between 0.5 and 1.5),
  style text not null default 'calma, clara e concisa',
  greeting text not null default '',
  after_hours_greeting text not null default '',
  farewell text not null default '',
  preferred_expressions text not null default '',
  forbidden_expressions text not null default '',
  silence_behaviour text not null default 'Aguardar alguns segundos e perguntar, com suavidade, se a pessoa ainda está em linha.',
  transfer_procedure text not null default 'Confirmar o motivo antes de transferir.',
  answer_mode text not null default 'always' check (answer_mode in ('always','after_hours','no_answer')),
  published_version int,
  updated_at timestamptz not null default now()
);
create table assistant_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  assistant_id uuid not null references assistants on delete cascade,
  version int not null,
  config jsonb not null,
  published_by uuid references users,
  created_at timestamptz not null default now(),
  unique (assistant_id, version)
);
create table voice_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations on delete cascade,
  provider text not null, provider_voice_id text not null, label text not null
);
create table assistant_tools (
  organization_id uuid not null references organizations on delete cascade,
  assistant_id uuid not null references assistants on delete cascade,
  tool text not null, enabled boolean not null default true,
  primary key (assistant_id, tool)
);
create table phone_numbers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  e164 text not null unique,
  provider text not null default 'twilio',
  label text not null default '',
  fallback_e164 text
);
create table call_routing_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  area text not null,
  professional_id uuid not null references professionals on delete cascade,
  priority int not null default 0
);

create table contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  name text,
  phone_e164 text,
  email text,
  is_client boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on contacts (organization_id, phone_e164);
create table privacy_preferences (
  organization_id uuid not null references organizations on delete cascade,
  contact_id uuid primary key references contacts on delete cascade,
  no_transcripts boolean not null default false,
  updated_at timestamptz not null default now()
);

create table pipeline_stages (
  organization_id uuid not null references organizations on delete cascade,
  key text not null,
  label text not null,
  position int not null,
  primary key (organization_id, key)
);
-- um cartão do pipeline = contacto + tema
create table leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  contact_id uuid not null references contacts on delete cascade,
  theme text not null,
  title text not null,
  stage text not null default 'new',
  priority text not null default 'normal' check (priority in ('baixa','normal','alta','urgente')),
  professional_id uuid references professionals on delete set null,
  description text not null default '',
  intent text,
  details jsonb not null default '{}',
  environment text not null default 'live' check (environment in ('live','test')),
  position double precision not null default extract(epoch from now()),
  locked_by_human boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, stage) references pipeline_stages (organization_id, key)
);
create index on leads (organization_id, stage, position);
create unique index leads_one_open_per_theme on leads (organization_id, contact_id, theme, environment)
  where stage not in ('converted','closed');

create table calls (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  environment text not null check (environment in ('live','test')),
  transport text not null check (transport in ('twilio','browser')),
  provider_call_id text unique,
  from_e164 text,
  to_e164 text,
  contact_id uuid references contacts on delete set null,
  lead_id uuid references leads on delete set null,
  status text not null default 'active' check (status in ('active','completed','failed','transferred')),
  outcome text,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  metrics jsonb not null default '{}'
);
create index on calls (organization_id, started_at desc);
create table call_events (
  id bigserial primary key,
  organization_id uuid not null references organizations on delete cascade,
  call_id uuid not null references calls on delete cascade,
  type text not null,
  data jsonb not null default '{}',
  at timestamptz not null default now()
);
create table call_transcripts (
  id bigserial primary key,
  organization_id uuid not null references organizations on delete cascade,
  call_id uuid not null references calls on delete cascade,
  speaker text not null check (speaker in ('caller','assistant')),
  text text not null,
  at timestamptz not null default now()
);
create table call_summaries (
  call_id uuid primary key references calls on delete cascade,
  organization_id uuid not null references organizations on delete cascade,
  data jsonb not null,
  method text not null,
  created_at timestamptz not null default now()
);
create table call_recordings (
  call_id uuid primary key references calls on delete cascade,
  organization_id uuid not null references organizations on delete cascade,
  storage_key text not null,
  created_at timestamptz not null default now()
);
create table appointments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  professional_id uuid not null references professionals on delete cascade,
  contact_id uuid not null references contacts on delete cascade,
  lead_id uuid references leads on delete set null,
  call_id uuid references calls on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  mode text not null default 'presencial' check (mode in ('presencial','telefone','video')),
  status text not null default 'confirmed' check (status in ('confirmed','cancelled','done')),
  environment text not null default 'live' check (environment in ('live','test')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  exclude using gist (professional_id with =, environment with =, tstzrange(starts_at, ends_at) with &&) where (status = 'confirmed')
);
create table tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  lead_id uuid references leads on delete cascade,
  call_id uuid references calls on delete set null,
  professional_id uuid references professionals on delete set null,
  kind text not null check (kind in ('callback','internal','escalation')),
  title text not null,
  due_note text,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create table notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  professional_id uuid references professionals on delete set null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  type text not null check (type in ('manual','qa','website','pdf','text')),
  origin text not null,
  created_at timestamptz not null default now()
);
create table knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  source_id uuid not null references knowledge_sources on delete cascade,
  title text not null,
  content text not null,
  version int not null default 1,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  approved_by uuid references users,
  approved_at timestamptz,
  updated_at timestamptz not null default now()
);
create table knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  document_id uuid not null references knowledge_documents on delete cascade,
  content text not null,
  embedding real[],
  tsv tsvector generated always as (to_tsvector('portuguese', f_unaccent(content))) stored
);
create index on knowledge_chunks using gin (tsv);

create table automation_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  trigger text not null, action jsonb not null, enabled boolean not null default true
);
create table integrations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  kind text not null, config_encrypted bytea, status text not null default 'disconnected'
);
create table subscriptions (
  organization_id uuid primary key references organizations on delete cascade,
  plan text not null default 'trial', included_minutes int not null default 0, stripe_id text
);
create table usage_events (
  id bigserial primary key,
  organization_id uuid not null references organizations on delete cascade,
  call_id uuid references calls on delete set null,
  kind text not null, quantity numeric not null,
  at timestamptz not null default now()
);
create table audit_logs (
  id bigserial primary key,
  organization_id uuid not null references organizations on delete cascade,
  actor text not null,
  action text not null,
  data jsonb not null default '{}',
  at timestamptz not null default now()
);
create table quality_evaluations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  call_id uuid not null references calls on delete cascade,
  kind text not null, note text not null default '',
  created_at timestamptz not null default now()
);
create table tool_executions (
  organization_id uuid not null references organizations on delete cascade,
  call_id uuid not null references calls on delete cascade,
  idempotency_key text not null,
  tool text not null,
  result jsonb,
  at timestamptz not null default now(),
  primary key (call_id, idempotency_key)
);
create table jobs (
  id bigserial primary key,
  organization_id uuid not null references organizations on delete cascade,
  kind text not null, payload jsonb not null,
  attempts int not null default 0,
  run_after timestamptz not null default now(),
  done_at timestamptz, last_error text
);

-- isolamento por organização imposto pela base de dados
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'emma_app') then create role emma_app nologin; end if;
end $$;
grant usage on schema public to emma_app;
grant select, insert, update, delete on all tables in schema public to emma_app;
grant usage, select on all sequences in schema public to emma_app;

do $$
declare t text;
begin
  for t in select c.table_name from information_schema.columns c
           where c.table_schema='public' and c.column_name='organization_id'
             and c.table_name not in ('memberships','sessions')
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy org_isolation on %I using (organization_id = nullif(current_setting(''app.org_id'', true), '''')::uuid) with check (organization_id = nullif(current_setting(''app.org_id'', true), '''')::uuid)', t);
  end loop;
end $$;

alter table organizations enable row level security;
create policy org_isolation on organizations using (id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (id = nullif(current_setting('app.org_id', true), '')::uuid);
revoke all on users, sessions, memberships, jobs from emma_app;
grant insert on jobs to emma_app;
grant usage, select on sequence jobs_id_seq to emma_app;
grant select (id, name) on users to emma_app;
