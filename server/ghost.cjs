const dotenv = require('dotenv');
const { heartbeatTasks } = require('./state.cjs');

dotenv.config();

const heartbeatMinutes = Number(process.env.HEARTBEAT_MINUTES ?? 15);

function sweepQueue() {
  const stamp = new Date().toISOString();
  for (const task of heartbeatTasks) {
    console.log(`[${stamp}] heartbeat:${task.id} agent=${task.agentId} cadence=${task.cadenceMinutes}m status=${task.status}`);
  }
}

sweepQueue();
setInterval(sweepQueue, heartbeatMinutes * 60 * 1000);
