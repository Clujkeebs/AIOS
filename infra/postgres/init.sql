create extension if not exists vector;
create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  created_at timestamptz not null default now()
);

create table if not exists agents (
  id text primary key,
  name text not null,
  role text not null,
  status text not null default 'idle' check (status in ('idle', 'running', 'error', 'paused')),
  soul_md text not null,
  model_provider text not null default 'groq',
  model_name text not null default 'llama-3.1-70b-versatile',
  free_mode boolean not null default false,
  last_heartbeat_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists encrypted_messages (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references agents(id) on delete cascade,
  thread_id text not null,
  role text not null check (role in ('user', 'assistant', 'system', 'tool')),
  ciphertext text not null,
  iv text not null,
  tag text not null,
  created_at timestamptz not null default now()
);

create index if not exists encrypted_messages_agent_created_idx
  on encrypted_messages (agent_id, created_at);

create table if not exists memories (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references agents(id) on delete cascade,
  thread_id text not null,
  summary text not null,
  source text not null default 'agent',
  embedding vector(1536),
  weight integer not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists memories_agent_created_idx
  on memories (agent_id, created_at desc);

create index if not exists memories_embedding_idx
  on memories using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

create table if not exists secret_refs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references users(id) on delete set null,
  provider text not null,
  label text not null,
  ciphertext text not null,
  iv text not null,
  tag text not null,
  created_at timestamptz not null default now()
);

create index if not exists secret_refs_provider_idx
  on secret_refs (provider, created_at desc);

create table if not exists heartbeat_tasks (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references agents(id) on delete cascade,
  title text not null,
  cadence_minutes integer not null default 15 check (cadence_minutes >= 1),
  status text not null default 'queued' check (status in ('queued', 'healthy', 'running', 'error', 'paused')),
  last_run_at timestamptz,
  next_run_at timestamptz not null default now(),
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists heartbeat_tasks_next_run_idx
  on heartbeat_tasks (next_run_at, status);

create table if not exists agent_events (
  id uuid primary key default gen_random_uuid(),
  agent_id text references agents(id) on delete cascade,
  level text not null default 'info' check (level in ('debug', 'info', 'warn', 'error')),
  message text not null,
  data jsonb not null default '{}',
  screenshot_base64 text,
  created_at timestamptz not null default now()
);

create index if not exists agent_events_agent_created_idx
  on agent_events (agent_id, created_at desc);

create or replace function match_agent_memories(
  query_embedding vector(1536),
  match_agent_id text,
  match_count int default 6
)
returns table (
  id uuid,
  agent_id text,
  summary text,
  source text,
  similarity float,
  created_at timestamptz
)
language sql stable
as $$
  select
    memories.id,
    memories.agent_id,
    memories.summary,
    memories.source,
    1 - (memories.embedding <=> query_embedding) as similarity,
    memories.created_at
  from memories
  where memories.agent_id = match_agent_id
    and memories.embedding is not null
  order by memories.embedding <=> query_embedding
  limit match_count;
$$;
