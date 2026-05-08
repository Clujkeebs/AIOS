const { getSecretValue, logEvent } = require('./db.cjs');

async function callGroq(agent, messages) {
  const secretRef = process.env.GROQ_SECRET_REF;
  if (!secretRef) throw new Error('GROQ_SECRET_REF is not configured');
  const apiKey = await getSecretValue(secretRef);
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: agent.modelName || 'llama-3.1-70b-versatile',
      messages: messages.map(({ role, content }) => ({ role, content })),
      temperature: 0.2
    })
  });

  if (!response.ok) throw new Error(`Groq request failed: ${response.status} ${await response.text()}`);
  const data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

async function callOllama(agent, messages) {
  const baseUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: agent.modelName || 'llama3',
      messages: messages.map(({ role, content }) => ({ role, content })),
      stream: false
    })
  });

  if (!response.ok) throw new Error(`Ollama request failed: ${response.status} ${await response.text()}`);
  const data = await response.json();
  return data.message?.content || '';
}

async function callAgentModel(agent, messages) {
  await logEvent(agent.id, 'info', 'Model request prepared without exposing raw credentials to prompt', {
    provider: agent.modelProvider,
    freeMode: agent.freeMode
  });

  if (agent.freeMode || agent.modelProvider === 'ollama') {
    return callOllama(agent, messages);
  }

  if (agent.modelProvider === 'groq') {
    return callGroq(agent, messages);
  }

  throw new Error(`Unsupported model provider: ${agent.modelProvider}`);
}

module.exports = { callAgentModel };
