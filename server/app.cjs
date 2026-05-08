const express = require('express');
const dotenv = require('dotenv');
const { appendMessage, getCompressedContext, hasSupabase, listState, seedAgents } = require('./db.cjs');
const { callToolThroughProxy, listSecretRefs, storeSecret } = require('./secrets.cjs');
const { validateSkill } = require('./skillValidator.cjs');

dotenv.config();

const app = express();

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'omniclaw-nexus-api',
    database: hasSupabase ? 'supabase' : 'memory',
    sanctum: 'aes-256-gcm',
    ghostMode: 'online'
  });
});

app.post('/api/bootstrap', async (_req, res, next) => {
  try {
    await seedAgents();
    res.json({ ok: true, database: hasSupabase ? 'supabase' : 'memory' });
  } catch (error) {
    next(error);
  }
});

app.get('/api/agents', async (_req, res, next) => {
  try {
    res.json(await listState());
  } catch (error) {
    next(error);
  }
});

app.post('/api/agents/:agentId/messages', async (req, res, next) => {
  try {
    res.json(await appendMessage(req.params.agentId, String(req.body.content ?? '')));
  } catch (error) {
    next(error);
  }
});

app.get('/api/agents/:agentId/context', async (req, res, next) => {
  try {
    res.json({ context: await getCompressedContext(req.params.agentId) });
  } catch (error) {
    next(error);
  }
});

app.get('/api/secrets', (_req, res) => {
  res.json({ secrets: listSecretRefs() });
});

app.post('/api/secrets', (req, res) => {
  const { provider, label, secret } = req.body;
  res.status(201).json({ secret: storeSecret(provider, label, secret) });
});

app.post('/api/tools/proxy', async (req, res, next) => {
  try {
    res.json(await callToolThroughProxy(req.body));
  } catch (error) {
    next(error);
  }
});

app.post('/api/skills/scan', (req, res) => {
  res.json(validateSkill(String(req.body.source ?? '')));
});

app.use((error, _req, res, _next) => {
  res.status(400).json({ error: error.message });
});

module.exports = app;
