const { decryptAtRest, encryptAtRest } = require('./crypto.cjs');
const { compressThread } = require('./context.cjs');

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasSupabase = Boolean(supabaseUrl && serviceKey);

function assertSupabase() {
  if (!hasSupabase) {
    const error = new Error('Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
    error.code = 'SETUP_REQUIRED';
    throw error;
  }
}

function endpoint(table, query = '') {
  assertSupabase();
  return `${supabaseUrl}/rest/v1/${table}${query}`;
}

async function request(table, options = {}, query = '') {
  const response = await fetch(endpoint(table, query), {
    ...options,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(options.headers ?? {})
    }
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Supabase ${table} request failed: ${response.status} ${detail}`);
  }

  if (response.status === 204) return null;
  return response.json();
}

function decryptMessage(row) {
  return {
    id: row.id,
    role: row.role,
    content: decryptAtRest({
      ciphertext: row.ciphertext,
      iv: row.iv,
      tag: row.tag
    }),
    createdAt: row.created_at
  };
}

async function listState() {
  assertSupabase();

  const [agentRows, messageRows, taskRows, eventRows] = await Promise.all([
    request('agents', { method: 'GET' }, '?select=*&order=created_at.asc'),
    request('encrypted_messages', { method: 'GET' }, '?select=*&order=created_at.asc'),
    request('heartbeat_tasks', { method: 'GET' }, '?select=*&order=next_run_at.asc'),
    request('agent_events', { method: 'GET' }, '?select=*&order=created_at.desc&limit=80')
  ]);

  const agents = agentRows.map((agent) => ({
    id: agent.id,
    name: agent.name,
    role: agent.role,
    status: agent.status,
    soul: agent.soul_md,
    modelProvider: agent.model_provider,
    modelName: agent.model_name,
    freeMode: agent.free_mode,
    lastHeartbeatAt: agent.last_heartbeat_at
  }));

  const threads = {};
  for (const agent of agents) threads[agent.id] = [];
  for (const row of messageRows) {
    threads[row.agent_id] ??= [];
    threads[row.agent_id].push(decryptMessage(row));
  }

  return {
    mode: 'supabase',
    agents,
    threads,
    heartbeatTasks: taskRows.map((task) => ({
      id: task.id,
      agentId: task.agent_id,
      title: task.title,
      cadenceMinutes: task.cadence_minutes,
      status: task.status,
      nextRun: task.next_run_at
    })),
    telemetry: eventRows.map((event) => ({
      id: event.id,
      agentId: event.agent_id,
      level: event.level,
      message: event.message,
      data: event.data,
      createdAt: event.created_at
    }))
  };
}

async function createAgent(input) {
  assertSupabase();
  const id = input.id || input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const [agent] = await request('agents', {
    method: 'POST',
    body: JSON.stringify({
      id,
      name: input.name,
      role: input.role || 'Agent',
      status: 'idle',
      soul_md: input.soul,
      model_provider: input.freeMode ? 'ollama' : (input.modelProvider || 'groq'),
      model_name: input.freeMode ? 'llama3' : (input.modelName || 'llama-3.1-70b-versatile'),
      free_mode: Boolean(input.freeMode)
    })
  });

  await request('heartbeat_tasks', {
    method: 'POST',
    body: JSON.stringify({
      agent_id: id,
      title: 'Heartbeat checklist sweep',
      cadence_minutes: 15,
      status: 'queued',
      next_run_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      payload: { kind: 'heartbeat' }
    })
  });

  return agent;
}

async function setAgentMode(agentId, input) {
  assertSupabase();
  const [agent] = await request('agents', {
    method: 'PATCH',
    body: JSON.stringify({
      free_mode: Boolean(input.freeMode),
      model_provider: input.modelProvider,
      model_name: input.modelName
    })
  }, `?id=eq.${encodeURIComponent(agentId)}`);
  return agent;
}

async function writeMessage(agentId, role, content, threadId = agentId) {
  assertSupabase();
  const encrypted = encryptAtRest(content);
  const [row] = await request('encrypted_messages', {
    method: 'POST',
    body: JSON.stringify({
      agent_id: agentId,
      thread_id: threadId,
      role,
      ...encrypted
    })
  });
  return decryptMessage(row);
}

async function appendUserMessage(agentId, content) {
  const message = await writeMessage(agentId, 'user', content);
  await logEvent(agentId, 'info', 'User message queued for background execution', { queued: true });
  return message;
}

async function listThread(agentId) {
  assertSupabase();
  const rows = await request(
    'encrypted_messages',
    { method: 'GET' },
    `?select=*&agent_id=eq.${encodeURIComponent(agentId)}&order=created_at.asc`
  );
  return rows.map(decryptMessage);
}

async function getAgent(agentId) {
  assertSupabase();
  const rows = await request('agents', { method: 'GET' }, `?select=*&id=eq.${encodeURIComponent(agentId)}&limit=1`);
  return rows[0] ? {
    id: rows[0].id,
    name: rows[0].name,
    role: rows[0].role,
    status: rows[0].status,
    soul: rows[0].soul_md,
    modelProvider: rows[0].model_provider,
    modelName: rows[0].model_name,
    freeMode: rows[0].free_mode
  } : null;
}

async function updateAgentStatus(agentId, status) {
  assertSupabase();
  await request('agents', {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      status,
      last_heartbeat_at: new Date().toISOString()
    })
  }, `?id=eq.${encodeURIComponent(agentId)}`);
}

async function logEvent(agentId, level, message, data = {}) {
  assertSupabase();
  const [event] = await request('agent_events', {
    method: 'POST',
    body: JSON.stringify({
      agent_id: agentId,
      level,
      message,
      data
    })
  });
  return event;
}

async function storeMemory(agentId, content, source = 'agent', embedding = null) {
  assertSupabase();
  const summary = typeof content === 'string' ? content : JSON.stringify(content);
  const [memory] = await request('memories', {
    method: 'POST',
    body: JSON.stringify({
      agent_id: agentId,
      thread_id: agentId,
      summary,
      source,
      embedding,
      weight: 1
    })
  });
  return memory;
}

async function retrieveMemories(agentId, query, limit = 6) {
  assertSupabase();
  const safeQuery = String(query || '').trim();
  if (!safeQuery) return [];

  const tokens = safeQuery.split(/\s+/).filter((token) => token.length > 3).slice(0, 6);
  if (!tokens.length) return [];

  const filter = tokens.map((token) => `summary.ilike.%${encodeURIComponent(token)}%`).join(',');
  const rows = await request(
    'memories',
    { method: 'GET' },
    `?select=*&agent_id=eq.${encodeURIComponent(agentId)}&or=(${filter})&order=weight.desc,created_at.desc&limit=${limit}`
  );
  return rows;
}

async function buildTurnContext(agentId, latestUserMessage) {
  const agent = await getAgent(agentId);
  if (!agent) throw new Error(`Agent ${agentId} not found`);

  const [thread, memories] = await Promise.all([
    listThread(agentId),
    retrieveMemories(agentId, latestUserMessage)
  ]);

  return {
    agent,
    memories,
    messages: compressThread(agent, [
      {
        id: 'memory',
        role: 'system',
        content: memories.length
          ? `Retrieved long-term memories:\n${memories.map((memory) => `- ${memory.summary}`).join('\n')}`
          : 'No relevant long-term memories were retrieved for this turn.',
        createdAt: new Date().toISOString()
      },
      ...thread
    ])
  };
}

async function dueHeartbeatTasks(now = new Date()) {
  assertSupabase();
  return request(
    'heartbeat_tasks',
    { method: 'GET' },
    `?select=*&next_run_at=lte.${encodeURIComponent(now.toISOString())}&status=in.(queued,healthy)&order=next_run_at.asc`
  );
}

async function completeHeartbeatTask(task) {
  assertSupabase();
  const next = new Date(Date.now() + Number(task.cadence_minutes || 15) * 60 * 1000).toISOString();
  await request('heartbeat_tasks', {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      status: 'healthy',
      last_run_at: new Date().toISOString(),
      next_run_at: next
    })
  }, `?id=eq.${encodeURIComponent(task.id)}`);
}

async function saveSecret(ownerId, provider, label, secret) {
  assertSupabase();
  const encrypted = encryptAtRest(secret);
  const [row] = await request('secret_refs', {
    method: 'POST',
    body: JSON.stringify({
      owner_id: ownerId || null,
      provider,
      label,
      ...encrypted
    })
  });
  return { id: row.id, provider: row.provider, label: row.label };
}

async function getSecretValue(secretRef) {
  assertSupabase();
  const rows = await request('secret_refs', { method: 'GET' }, `?select=*&id=eq.${encodeURIComponent(secretRef)}&limit=1`);
  if (!rows[0]) throw new Error('Secret reference not found');
  return decryptAtRest({
    ciphertext: rows[0].ciphertext,
    iv: rows[0].iv,
    tag: rows[0].tag
  });
}

async function listSecretRefs() {
  assertSupabase();
  return request('secret_refs', { method: 'GET' }, '?select=id,provider,label,created_at&order=created_at.desc');
}

module.exports = {
  appendUserMessage,
  buildTurnContext,
  completeHeartbeatTask,
  createAgent,
  dueHeartbeatTasks,
  getSecretValue,
  hasSupabase,
  listSecretRefs,
  listState,
  logEvent,
  retrieveMemories,
  saveSecret,
  setAgentMode,
  storeMemory,
  updateAgentStatus,
  writeMessage
};
