alter table organizations
  add column team_email text,
  add column email_team boolean not null default true,
  add column email_client boolean not null default true;

create table email_outbox (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations on delete cascade,
  call_id uuid not null references calls on delete cascade,
  kind text not null check (kind in ('client','team')),
  recipient text not null,
  subject text not null,
  body text not null,
  status text not null default 'pending' check (status in ('pending','sent','skipped','failed')),
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (call_id, kind)
);
alter table email_outbox enable row level security;
create policy org_isolation on email_outbox using (organization_id = nullif(current_setting('app.org_id', true), '')::uuid)
  with check (organization_id = nullif(current_setting('app.org_id', true), '')::uuid);
grant select, insert, update, delete on email_outbox to emma_app;
