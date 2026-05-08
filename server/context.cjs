const MAX_RECENT_MESSAGES = 10;
const MAX_SUMMARY_CHARS = 1200;

function compressThread(agent, messages) {
  const recent = messages.slice(-MAX_RECENT_MESSAGES);
  const older = messages.slice(0, -MAX_RECENT_MESSAGES);
  const summary = older.length
    ? summarizeMessages(older)
    : 'No long-term summary has been created yet.';

  return [
    {
      role: 'system',
      content: `SOUL.md for ${agent.name}\n${agent.soul}\n\nThis identity has priority over stale chat context.`
    },
    {
      role: 'system',
      content: `Compressed long-term memory:\n${summary}`
    },
    ...recent
  ];
}

function summarizeMessages(messages) {
  const bySpeaker = messages
    .map((message) => `${message.role}: ${message.content}`)
    .join('\n')
    .replace(/\s+/g, ' ')
    .trim();

  if (bySpeaker.length <= MAX_SUMMARY_CHARS) {
    return bySpeaker;
  }

  return `${bySpeaker.slice(0, MAX_SUMMARY_CHARS - 120)} ... Key invariant: preserve user goals, security constraints, tool results, open tasks, and agent-specific instructions.`;
}

module.exports = { compressThread, summarizeMessages };
