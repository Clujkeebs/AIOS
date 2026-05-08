let Queue;
let Worker;

function loadBull() {
  if (!Queue || !Worker) {
    ({ Queue, Worker } = require('bullmq'));
  }
  return { Queue, Worker };
}

function redisConnection() {
  if (!process.env.REDIS_URL) {
    const error = new Error('Redis is not configured. Set REDIS_URL for background execution.');
    error.code = 'QUEUE_SETUP_REQUIRED';
    throw error;
  }
  return { connection: { url: process.env.REDIS_URL } };
}

function agentQueue() {
  const bull = loadBull();
  return new bull.Queue('agent-turns', {
    ...redisConnection(),
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 1000,
      removeOnFail: 1000
    }
  });
}

async function enqueueAgentTurn(agentId, input) {
  const queue = agentQueue();
  return queue.add('agent-turn', {
    agentId,
    input,
    createdAt: new Date().toISOString()
  });
}

async function enqueueHeartbeat(agentId, taskId) {
  const queue = agentQueue();
  return queue.add('heartbeat', {
    agentId,
    taskId,
    createdAt: new Date().toISOString()
  });
}

function createAgentWorker(processor) {
  const bull = loadBull();
  return new bull.Worker('agent-turns', processor, {
    ...redisConnection(),
    concurrency: Number(process.env.AGENT_WORKER_CONCURRENCY ?? 8),
    lockDuration: 5 * 60 * 1000,
    stalledInterval: 30 * 1000
  });
}

module.exports = {
  createAgentWorker,
  enqueueAgentTurn,
  enqueueHeartbeat
};
