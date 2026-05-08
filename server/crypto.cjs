const crypto = require('node:crypto');

const ALGORITHM = 'aes-256-gcm';

function getKey() {
  const raw = process.env.AES_MASTER_KEY ?? 'local-dev-master-key-change-before-prod';
  return crypto.createHash('sha256').update(raw).digest();
}

function encryptAtRest(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  const plaintext = JSON.stringify(value);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);

  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64')
  };
}

function decryptAtRest(payload) {
  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), Buffer.from(payload.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'base64')),
    decipher.final()
  ]).toString('utf8');

  return JSON.parse(plaintext);
}

module.exports = { encryptAtRest, decryptAtRest };
