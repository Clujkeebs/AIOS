const { randomUUID } = require('node:crypto');
const { compressThread } = require('./context.cjs');

const agents = [
  {
    id: 'researcher',
    name: 'Researcher',
    role: 'Evidence and long-term memory',
    status: 'Indexing sources',
    soul: 'Curious, source-driven, skeptical. Preserve citations, unresolved assumptions, and task evidence.'
  },
  {
    id: 'coder',
    name: 'Coder',
    role: 'Implementation and code review',
    status: 'Ready',
    soul: 'Pragmatic implementation agent. Prefer small diffs, tests, and explicit risks over speculative rewrites.'
  },
  {
    id: 'security',
    name: 'Security',
    role: 'Skill vetting and Sanctum policy',
    status: 'Guarding vault',
    soul: 'Adversarial reviewer. Protect secrets, sandbox tools, and reject prompt-level credential exposure.'
  },
  {
    id: 'operator',
    name: 'Operator',
    role: 'Ghost Mode and queue uptime',
    status: 'Heartbeat online',
    soul: '24/7 coordinator. Owns heartbeat queues, uptime, retries, and autonomous task status.'
  }
];

const threads = {
  researcher: [
    {
      id: 'm1',
      role: 'system',
      content: 'Thread created with persistent pgvector memory enabled.',
      createdAt: new Date().toISOString()
    },
    {
      id: 'm2',
      role: 'assistant',
      content: 'I am tracking source-backed findings and will hand off summarized evidence when tagged.',
      createdAt: new Date().toISOString()
    }
  ],
  coder: [
    {
      id: 'm3',
      role: 'assistant',
      content: 'Ready to implement bounded changes and ask Security to review risky skills before activation.',
      createdAt: new Date().toISOString()
    }
  ],
  security: [
    {
      id: 'm4',
      role: 'assistant',
      content: 'Credential policy active: agents receive secret references only; raw keys stay inside Sanctum.',
      createdAt: new Date().toISOString()
    }
  ],
  operator: [
    {
      id: 'm5',
      role: 'assistant',
      content: 'Ghost Mode heartbeat is configured for 15 minute queue sweeps with daemon-safe retries.',
      createdAt: new Date().toISOString()
    }
  ]
};

const heartbeatTasks = [
  {
    id: 'hb_1',
    agentId: 'operator',
    title: 'Sweep autonomous task queue',
    cadenceMinutes: 15,
    status: 'healthy',
    nextRun: 'in 12 minutes'
  },
  {
    id: 'hb_2',
    agentId: 'researcher',
    title: 'Refresh watched market and email monitors',
    cadenceMinutes: 30,
    status: 'queued',
    nextRun: 'in 24 minutes'
  }
];

function appendMessage(agentId, content) {
  const message = {
    id: randomUUID(),
    role: 'user',
    content,
    createdAt: new Date().toISOString()
  };
  threads[agentId] = [...(threads[agentId] ?? []), message];

  const taggedAgents = Array.from(content.matchAll(/@([a-zA-Z0-9_-]+)/g)).map((match) => match[1].toLowerCase());
  const handoff = taggedAgents.length
    ? `Tagged ${taggedAgents.join(', ')} into the thread. I will merge their latest compressed memory before the next model call.`
    : 'Message received. I will send a compressed context window with SOUL.md pinned first.';

  threads[agentId].push({
    id: randomUUID(),
    role: 'assistant',
    content: handoff,
    createdAt: new Date().toISOString()
  });

  return threads[agentId];
}

function getCompressedContext(agentId) {
  const agent = agents.find((item) => item.id === agentId) ?? agents[0];
  return compressThread(agent, threads[agentId] ?? []);
}

module.exports = { agents, appendMessage, getCompressedContext, heartbeatTasks, threads };
module.exports.compressThreadForExternal = compressThread;
