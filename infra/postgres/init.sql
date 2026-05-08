create extension if not exists vector;
create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists agents (
  id text primary key,
  name text not null,
  role text not null,
  status text not null,
  soul_md text not null,
  created_at timestamptz not null default now()
);

insert into agents (id, name, role, status, soul_md)
values
  (
    'researcher',
    'Researcher',
    'Evidence and long-term memory',
    'Indexing sources',
    'Curious, source-driven, skeptical. Preserve citations, unresolved assumptions, and task evidence.'
  ),
  (
    'coder',
    'Coder',
    'Implementation and code review',
    'Ready',
    'Pragmatic implementation agent. Prefer small diffs, tests, and explicit risks over speculative rewrites.'
  ),
  (
    'security',
    'Security',
    'Skill vetting and Sanctum policy',
    'Guarding vault',
    'Adversarial reviewer. Protect secrets, sandbox tools, and reject prompt-level credential exposure.'
  ),
  (
    'operator',
    'Operator',
    'Ghost Mode and queue uptime',
    'Heartbeat online',
    '24/7 coordinator. Owns heartbeat queues, uptime, retries, and autonomous task status.'
  )
on conflict (id) do update
set name = excluded.name,
    role = excluded.role,
    status = excluded.status,
    soul_md = excluded.soul_md;

create table if not exists encrypted_messages (
  id uuid primary key default gen_random_uuid(),
  agent_id text references agents(id),
  thread_id text not null,
  role text not null,
  ciphertext text not null,
  iv text not null,
  tag text not null,
  created_at timestamptz not null default now()
);

create index if not exists encrypted_messages_agent_created_idx
  on encrypted_messages (agent_id, created_at);

create table if not exists memories (
  id uuid primary key default gen_random_uuid(),
  agent_id text references agents(id),
  thread_id text not null,
  summary text not null,
  embedding vector(1536),
  weight integer not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists memories_agent_created_idx
  on memories (agent_id, created_at desc);

create table if not exists secret_refs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references users(id),
  provider text not null,
  label text not null,
  ciphertext text not null,
  iv text not null,
  tag text not null,
  created_at timestamptz not null default now()
);

create table if not exists heartbeat_tasks (
  id uuid primary key default gen_random_uuid(),
  agent_id text references agents(id),
  title text not null,
  cadence_minutes integer not null default 15,
  status text not null default 'queued',
  last_run_at timestamptz,
  next_run_at timestamptz not null default now(),
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

insert into heartbeat_tasks (agent_id, title, cadence_minutes, status, next_run_at, payload)
values
  ('operator', 'Sweep autonomous task queue', 15, 'healthy', now() + interval '12 minutes', '{"kind":"queue_sweep"}'),
  ('researcher', 'Refresh watched market and email monitors', 30, 'queued', now() + interval '24 minutes', '{"kind":"monitor_refresh"}')
on conflict do nothing;

create index if not exists heartbeat_tasks_next_run_idx
  on heartbeat_tasks (next_run_at, status);
