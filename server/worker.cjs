const dotenv = require('dotenv');
const { createAgentWorker, enqueueHeartbeat } = require('./queue.cjs');
const {
  buildTurnContext,
  completeHeartbeatTask,
  dueHeartbeatTasks,
  logEvent,
  storeMemory,
  updateAgentStatus,
  writeMessage
} = require('./db.cjs');
const { callAgentModel } = require('./providers.cjs');

dotenv.config();

async function processAgentTurn(job) {
  const { agentId, input, taskId } = job.data;
  await updateAgentStatus(agentId, 'running');
  await logEvent(agentId, 'info', `Worker started ${job.name}`, { jobId: job.id });

  try {
    const context = await buildTurnContext(agentId, input || 'heartbeat');
    const reply = await callAgentModel(context.agent, context.messages);

    if (reply) {
      await writeMessage(agentId, 'assistant', reply);
      await storeMemory(agentId, reply, job.name);
    }

    if (taskId) {
      await completeHeartbeatTask({ id: taskId, cadence_minutes: 15 });
    }

    await updateAgentStatus(agentId, 'idle');
    await logEvent(agentId, 'info', `Worker completed ${job.name}`, { jobId: job.id });
  } catch (error) {
    await updateAgentStatus(agentId, 'error');
    await logEvent(agentId, 'error', error.message, { jobId: job.id, name: job.name });
    throw error;
  }
}

async function sweepHeartbeats() {
  const tasks = await dueHeartbeatTasks();
  for (const task of tasks) {
    await enqueueHeartbeat(task.agent_id, task.id);
    await logEvent(task.agent_id, 'info', 'Heartbeat enqueued', { taskId: task.id });
  }
}

async function main() {
  const worker = createAgentWorker(processAgentTurn);
  worker.on('failed', (job, error) => {
    console.error(`agent job failed ${job?.id}: ${error.message}`);
  });

  await sweepHeartbeats();
  setInterval(() => {
    sweepHeartbeats().catch((error) => console.error(`heartbeat sweep failed: ${error.message}`));
  }, Number(process.env.HEARTBEAT_MINUTES ?? 15) * 60 * 1000);

  console.log('OmniClaw worker online');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
