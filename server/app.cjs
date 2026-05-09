const express = require('express');
const dotenv = require('dotenv');
const {
  appendUserMessage,
  createAgent,
  hasSupabase,
  listSecretRefs,
  listState,
  saveSecret,
  setAgentMode
} = require('./db.cjs');
const { enqueueAgentTurn } = require('./queue.cjs');
const { validateSkill } = require('./skillValidator.cjs');
const { runBrowserTask } = require('./browser.cjs');
const device = require('./device.cjs');

dotenv.config();

const app = express();

app.use(express.json({ limit: '10mb' }));

function queueReady() {
  return Boolean(process.env.REDIS_URL);
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: hasSupabase && queueReady(),
    service: 'omniclaw-nexus-api',
    database: hasSupabase ? 'supabase' : 'setup_required',
    queue: queueReady() ? 'redis-bullmq' : 'setup_required',
    worker: 'external-process-required',
    sanctum: 'aes-256-gcm',
    ghostMode: queueReady() ? 'ready' : 'setup_required'
  });
});

app.post('/api/agents', async (req, res, next) => {
  try {
    res.status(201).json({ agent: await createAgent(req.body) });
  } catch (error) {
    next(error);
  }
});

app.patch('/api/agents/:agentId/model', async (req, res, next) => {
  try {
    res.json({ agent: await setAgentMode(req.params.agentId, req.body) });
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
    const content = String(req.body.content ?? '');
    const message = await appendUserMessage(req.params.agentId, content);
    const job = await enqueueAgentTurn(req.params.agentId, content);
    res.status(202).json({
      queued: true,
      jobId: job.id,
      message
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/secrets', async (_req, res, next) => {
  try {
    res.json({ secrets: await listSecretRefs() });
  } catch (error) {
    next(error);
  }
});

app.post('/api/secrets', async (req, res, next) => {
  try {
    const { ownerId, provider, label, secret } = req.body;
    res.status(201).json({ secret: await saveSecret(ownerId, provider, label, secret) });
  } catch (error) {
    next(error);
  }
});

app.post('/api/browser/run', async (req, res, next) => {
  try {
    res.json(await runBrowserTask(req.body));
  } catch (error) {
    next(error);
  }
});

app.post('/api/device/list', async (req, res, next) => {
  try {
    res.json({ entries: await device.listFiles(req.body.path) });
  } catch (error) {
    next(error);
  }
});

app.post('/api/device/read', async (req, res, next) => {
  try {
    res.json({ content: await device.readFile(req.body.path) });
  } catch (error) {
    next(error);
  }
});

app.post('/api/device/write', async (req, res, next) => {
  try {
    res.json(await device.writeFile(req.body.path, String(req.body.content ?? '')));
  } catch (error) {
    next(error);
  }
});

app.post('/api/device/run', async (req, res, next) => {
  try {
    res.json(await device.runCommand(req.body.command, req.body.args ?? [], req.body.cwd));
  } catch (error) {
    next(error);
  }
});

app.post('/api/skills/scan', (req, res) => {
  res.json(validateSkill(String(req.body.source ?? '')));
});

app.use((error, _req, res, _next) => {
  const setupRequired = error.code === 'SETUP_REQUIRED' || error.code === 'QUEUE_SETUP_REQUIRED';
  res.status(setupRequired ? 428 : 400).json({
    error: error.message,
    code: error.code || 'REQUEST_FAILED'
  });
});

module.exports = app;
