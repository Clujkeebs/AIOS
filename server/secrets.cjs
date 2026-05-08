const { randomUUID } = require('node:crypto');
const { encryptAtRest } = require('./crypto.cjs');

const vault = new Map();

function storeSecret(provider, label, secret) {
  const id = `sec_${randomUUID()}`;
  vault.set(id, {
    id,
    provider,
    label,
    ...encryptAtRest(secret)
  });

  return { id, provider, label };
}

function listSecretRefs() {
  return Array.from(vault.values()).map(({ id, provider, label }) => ({ id, provider, label }));
}

async function callToolThroughProxy(input) {
  const secret = vault.get(input.secretRef);
  if (!secret) {
    throw new Error('Secret reference not found');
  }

  return {
    ok: true,
    tool: input.tool,
    transport: 'backend-proxy',
    keyExposedToModel: false,
    audit: `Injected ${secret.provider} credential at transport layer for ${input.tool}.`,
    result: {
      status: 'simulated',
      requestShape: Object.keys(input.request)
    }
  };
}

module.exports = { callToolThroughProxy, listSecretRefs, storeSecret };
