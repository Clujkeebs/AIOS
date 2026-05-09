# OmniClaw Nexus

OmniClaw Nexus is a production-oriented Agentic OS: Supabase-backed agents, encrypted threads, Redis/BullMQ background execution, long-term memory, secure model credential injection, and a high-density command center UI.

No fake operational data is seeded or rendered. If Supabase or Redis is missing, the API returns `setup_required` and the UI shows an empty/setup state.

## Run Locally

```bash
npm install
npm run api:dev
npm run worker:dev
npm run dev
```

Open `http://localhost:3000` for the landing page or `http://localhost:3000/app` for the command center.

## Required Infrastructure

Create a Supabase project, open the SQL editor, and run [infra/postgres/init.sql](infra/postgres/init.sql).

Run Redis locally or use a hosted Redis service:

```bash
docker run -p 6379:6379 redis:7-alpine
```

Set:

```bash
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
AES_MASTER_KEY=replace-with-at-least-32-random-bytes
REDIS_URL=redis://localhost:6379
```

## Background Execution

Browser UI actions enqueue work into BullMQ. Agents run in `server/worker.cjs`, not the frontend browser thread.

```bash
npm run worker:dev
```

The worker:

- Polls `heartbeat_tasks` every `HEARTBEAT_MINUTES`, default `15`.
- Updates `agents.status` and `agents.last_heartbeat_at`.
- Writes inner-loop logs to `agent_events`.
- Rebuilds each turn with `SOUL.md`, recent thread context, and retrieved long-term memories.

## Secure Vault

Secrets are encrypted with AES-256-GCM before insertion into `secret_refs`.

Model providers receive credentials only inside backend transport calls. Raw keys are not inserted into prompts, chat messages, memories, or telemetry.

## Models

Supported provider paths:

- `ollama`: Free Mode, default model `llama3`, configured with `OLLAMA_BASE_URL`.
- `groq`: Hosted Llama/Mixtral style models. Set `GROQ_SECRET_REF` to the UUID of an encrypted Groq API key in `secret_refs`.

## Memory

Long-term memory uses Supabase Postgres with `pgvector`. The schema includes:

- `memories.embedding vector(1536)`
- `match_agent_memories(...)`
- encrypted message history in `encrypted_messages`

The current retrieval path uses stored memories plus text relevance, and the schema is ready for embedding-based retrieval when an embedding provider is connected.

## Docker

```bash
docker compose up --build
```

This starts the web UI, API, worker/Ghost daemon, Redis, and local pgvector Postgres.

## Vercel

The frontend builds to `dist`. API calls are handled by `api/[...path].js`, which reuses the Express app from `server/app.cjs`.

Set these Vercel environment variables:

```bash
AES_MASTER_KEY
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
REDIS_URL
GROQ_SECRET_REF
OLLAMA_BASE_URL
```

Vercel can host the dashboard and API, but the 24/7 worker should run as a separate long-lived process, Docker service, Railway worker, Fly machine, or similar daemon host.

## Local Device Access

Device access is intentionally local-only. It is disabled unless you set:

```bash
DEVICE_ACCESS_ENABLED=true
DEVICE_WORKSPACE_ROOT=/absolute/path/to/your/workspace
DEVICE_COMMAND_ALLOWLIST=git,npm,node,python,python3,ls,pwd,cat,rg
```

The local API then exposes device endpoints for workspace file listing, reading, writing, and allowlisted command execution. Do not enable `DEVICE_ACCESS_ENABLED` in public Vercel/serverless deployments.

The public Vercel site is a homepage and lightweight dashboard shell. The actual autonomous OS should run on your device or a trusted daemon host where it can access Playwright, local files, Redis, and approved commands.
