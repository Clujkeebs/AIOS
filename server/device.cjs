const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');

const enabled = process.env.DEVICE_ACCESS_ENABLED === 'true';
const root = path.resolve(process.env.DEVICE_WORKSPACE_ROOT || process.cwd());
const commandAllowlist = (process.env.DEVICE_COMMAND_ALLOWLIST || 'git,npm,node,python,python3,ls,pwd,cat,rg')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

function assertEnabled() {
  if (!enabled) {
    const error = new Error('Device access is disabled. Set DEVICE_ACCESS_ENABLED=true for local runtimes only.');
    error.code = 'DEVICE_ACCESS_DISABLED';
    throw error;
  }
}

function resolveInsideRoot(target = '.') {
  assertEnabled();
  const resolved = path.resolve(root, target);
  if (!resolved.startsWith(root)) {
    const error = new Error('Path escapes DEVICE_WORKSPACE_ROOT.');
    error.code = 'DEVICE_PATH_BLOCKED';
    throw error;
  }
  return resolved;
}

async function listFiles(target = '.') {
  const resolved = resolveInsideRoot(target);
  const entries = await fs.readdir(resolved, { withFileTypes: true });
  return entries.map((entry) => ({
    name: entry.name,
    type: entry.isDirectory() ? 'directory' : 'file'
  }));
}

async function readFile(target) {
  const resolved = resolveInsideRoot(target);
  return fs.readFile(resolved, 'utf8');
}

async function writeFile(target, content) {
  const resolved = resolveInsideRoot(target);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(resolved, content, 'utf8');
  return { ok: true, path: path.relative(root, resolved) };
}

function runCommand(command, args = [], cwd = '.') {
  assertEnabled();
  if (!commandAllowlist.includes(command)) {
    const error = new Error(`Command is not allowlisted: ${command}`);
    error.code = 'DEVICE_COMMAND_BLOCKED';
    throw error;
  }

  const resolvedCwd = resolveInsideRoot(cwd);

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: resolvedCwd,
      shell: false,
      env: { ...process.env }
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

module.exports = {
  listFiles,
  readFile,
  runCommand,
  writeFile
};
