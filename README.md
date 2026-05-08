# OmniClaw Nexus

OmniClaw Nexus is a web-based agent command center with a secure credential vault, persistent multi-agent chat, Ghost Mode daemon, context compression, global search, skill vetting, and a live canvas surface.

## Run Locally

```bash
npm install
npm run api:dev
npm run dev
```

Open `http://localhost:3000`.

The API runs on `http://localhost:8787`. Without Supabase credentials it uses in-memory state, which is useful for development.

## Supabase Database

Create a Supabase project, open the SQL editor, and run [infra/postgres/init.sql](infra/postgres/init.sql).

Then set:

```bash
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
AES_MASTER_KEY=replace-with-at-least-32-random-bytes
```

Messages are encrypted with AES-256-GCM before being inserted into `encrypted_messages`. Agents only see secret references; raw API keys remain server-side.

## Docker

```bash
docker compose up --build
```

This starts the web UI, API, Ghost daemon, Redis, and local pgvector Postgres.

## Vercel

The frontend builds to `dist`. API calls are handled by the Vercel function at `api/[...path].cjs`, which reuses the Express app from `server/app.cjs`.

Set these Vercel environment variables:

```bash
AES_MASTER_KEY
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
```
