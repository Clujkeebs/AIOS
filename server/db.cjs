const { decryptAtRest, encryptAtRest } = require('./crypto.cjs');
const memory = require('./state.cjs');

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasSupabase = Boolean(supabaseUrl && serviceKey);

function endpoint(table, query = '') {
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

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

async function seedAgents() {
  if (!hasSupabase) return;

  const rows = memory.agents.map((agent) => ({
    id: agent.id,
    name: agent.name,
    role: agent.role ?? agent.name,
    status: agent.status ?? 'online',
    soul_md: agent.soul
  }));

  await request('agents', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows)
  }, '?on_conflict=id');
}

async function listState() {
  if (!hasSupabase) {
    return {
      mode: 'memory',
      agents: memory.agents,
      threads: memory.threads,
      heartbeatTasks: memory.heartbeatTasks
    };
  }

  await seedAgents();
  const [agentRows, messageRows, taskRows] = await Promise.all([
    request('agents', { method: 'GET' }, '?select=*&order=created_at.asc'),
    request('encrypted_messages', { method: 'GET' }, '?select=*&order=created_at.asc'),
    request('heartbeat_tasks', { method: 'GET' }, '?select=*&order=next_run_at.asc')
  ]);

  const agents = agentRows.map((agent) => ({
    id: agent.id,
    name: agent.name,
    role: agent.role,
    status: agent.status,
    soul: agent.soul_md
  }));

  const threads = {};
  for (const row of messageRows) {
    const content = decryptAtRest({
      ciphertext: row.ciphertext,
      iv: row.iv,
      tag: row.tag
    });
    threads[row.agent_id] ??= [];
    threads[row.agent_id].push({
      id: row.id,
      role: row.role,
      content,
      createdAt: row.created_at
    });
  }

  for (const agent of agents) {
    threads[agent.id] ??= [];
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
    }))
  };
}

async function appendMessage(agentId, content) {
  if (!hasSupabase) {
    const messages = memory.appendMessage(agentId, content);
    return {
      messages,
      compressedContext: memory.getCompressedContext(agentId)
    };
  }

  await seedAgents();
  const taggedAgents = Array.from(content.matchAll(/@([a-zA-Z0-9_-]+)/g)).map((match) => match[1].toLowerCase());
  const handoff = taggedAgents.length
    ? `Tagged ${taggedAgents.join(', ')} into the thread. I will merge their latest compressed memory before the next model call.`
    : 'Message received. I will send a compressed context window with SOUL.md pinned first.';

  const rows = [
    {
      agent_id: agentId,
      thread_id: agentId,
      role: 'user',
      ...encryptAtRest(content)
    },
    {
      agent_id: agentId,
      thread_id: agentId,
      role: 'assistant',
      ...encryptAtRest(handoff)
    }
  ];

  await request('encrypted_messages', {
    method: 'POST',
    body: JSON.stringify(rows)
  });

  const state = await listState();
  const agent = state.agents.find((item) => item.id === agentId) ?? state.agents[0];
  const compressedContext = memory.compressThreadForExternal(agent, state.threads[agentId] ?? []);

  return {
    messages: state.threads[agentId] ?? [],
    compressedContext
  };
}

async function getCompressedContext(agentId) {
  if (!hasSupabase) {
    return memory.getCompressedContext(agentId);
  }

  const state = await listState();
  const agent = state.agents.find((item) => item.id === agentId) ?? state.agents[0];
  return memory.compressThreadForExternal(agent, state.threads[agentId] ?? []);
}

module.exports = {
  appendMessage,
  getCompressedContext,
  hasSupabase,
  listState,
  seedAgents
};
