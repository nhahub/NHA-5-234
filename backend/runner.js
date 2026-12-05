import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'workspace'));
const IS_WINDOWS = process.platform === 'win32';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const MAX_LOG_CHARS = 1_000_000;

export const target = () => process.env.TARGET || (process.env.MODE === 'aws' ? 'aws' : 'microk8s');

const STAGES = { provision: 'provisioning', configure: 'configuring', build: 'building', deploy: 'deploying' };
const SECRET_ENV_KEYS = ['DOCKER_TOKEN', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN', 'GEMINI_API_KEY'];

function redact(value) {
  let output = String(value);
  for (const key of SECRET_ENV_KEYS) {
    const secret = process.env[key];
    if (secret && secret.length >= 4) output = output.split(secret).join('[REDACTED]');
  }
  return output;
}

function makeSink(id) {
  let buffer = '';
  return (chunk) => {
    const text = redact(chunk.toString());
    db.prepare('UPDATE deployments SET logs = substr(logs || ?, -?) WHERE id = ?').run(text, MAX_LOG_CHARS, id);
    buffer += text;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      const stage = line.match(/^### STAGE: (\w+)/)?.[1];
      if (stage && STAGES[stage]) {
        db.prepare('UPDATE deployments SET status = ?, stage = ? WHERE id = ?').run(STAGES[stage], STAGES[stage], id);
      }
      const url = line.match(/^APP_URL=(\S+)/)?.[1];
      if (url) db.prepare('UPDATE deployments SET app_url = ? WHERE id = ?').run(url, id);
    }
  };
}

function windowsPathToWsl(value) {
  const match = path.resolve(value).replace(/\\/g, '/').match(/^([A-Za-z]):\/(.*)$/);
  if (!match) throw new Error(`Cannot convert Windows path to WSL path: ${value}`);
  return `/mnt/${match[1].toLowerCase()}/${match[2]}`;
}
const toShellPath = (value) => (IS_WINDOWS ? windowsPathToWsl(value) : value);
const shellQuote = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;

// Send environment exports over stdin instead of embedding credentials in bash's command line.
function bash(vars, command, { onOutput, timeout = 0 } = {}) {
  const exports = Object.entries(vars)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `export ${key}=${shellQuote(value)}`)
    .join('\n');
  const script = `${exports}\n${command}\n`;
  const [file, args] = IS_WINDOWS ? ['wsl.exe', ['bash', '-s']] : ['bash', ['-s']];

  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const safeEnv = IS_WINDOWS ? process.env : {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    HOME: process.env.HOME || '',
    USER: process.env.USER || '',
    LOGNAME: process.env.LOGNAME || '',
    LANG: process.env.LANG || 'C.UTF-8',
    LC_ALL: process.env.LC_ALL || '',
    TMPDIR: process.env.TMPDIR || '/tmp',
    TF_DATA_DIR: process.env.TF_DATA_DIR || '',
    AWS_CONFIG_FILE: process.env.AWS_CONFIG_FILE || '',
    AWS_SHARED_CREDENTIALS_FILE: process.env.AWS_SHARED_CREDENTIALS_FILE || '',
  };
  const child = spawn(file, args, { windowsHide: true, detached: !IS_WINDOWS, stdio: ['pipe', 'pipe', 'pipe'], env: safeEnv });
    let forceTimer;
    const timer = timeout ? setTimeout(() => {
      timedOut = true;
      if (!IS_WINDOWS && child.pid) {
        try { process.kill(-child.pid, 'SIGTERM'); } catch { /* process already exited */ }
        forceTimer = setTimeout(() => {
          try { process.kill(-child.pid, 'SIGKILL'); } catch { /* process already exited */ }
        }, 2000);
        forceTimer.unref();
      } else {
        child.kill();
      }
    }, timeout) : null;

    child.stdout.on('data', (data) => { stdout += data; onOutput?.(data); });
    child.stderr.on('data', (data) => { stderr += data; onOutput?.(data); });
    child.on('error', (error) => {
      stderr += error.message;
      onOutput?.(`\nPROCESS ERROR: ${error.message}\n`);
      clearTimeout(timer);
      clearTimeout(forceTimer);
      resolve({ code: 1, stdout, stderr, timedOut: false });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      clearTimeout(forceTimer);
      resolve({ code: timedOut ? 124 : (code ?? 1), stdout, stderr, timedOut });
    });
    child.stdin.end(script);
  });
}

function envFor(dep) {
  return {
    PROJECT_NAME: dep.name,
    REPO_URL: dep.repo_url,
    ENVIRONMENT: dep.environment,
    REPLICAS: String(dep.replicas),
    APP_PORT: String(dep.app_port),
    NODE_PORT: String(dep.node_port),
  };
}

function pipelineVars(dep) {
  const env = process.env;
  return {
    ...envFor(dep),
    DATA_DIR: toShellPath(DATA_DIR),
    TARGET: target(),
    DRY_RUN: env.DRY_RUN,
    DOCKER_USER: env.DOCKER_USER,
    DOCKER_TOKEN: env.DOCKER_TOKEN,
    MICROK8S_BIN: env.MICROK8S_BIN,
    SSH_KEY_PATH: env.SSH_KEY_PATH,
    INSTANCE_TYPE: env.INSTANCE_TYPE || 't3.micro',
    ADMIN_CIDR: env.ADMIN_CIDR,
    APP_INGRESS_CIDR: env.APP_INGRESS_CIDR,
    AWS_ACCESS_KEY_ID: env.AWS_ACCESS_KEY_ID,
    AWS_SECRET_ACCESS_KEY: env.AWS_SECRET_ACCESS_KEY,
    AWS_SESSION_TOKEN: env.AWS_SESSION_TOKEN,
    AWS_DEFAULT_REGION: env.AWS_DEFAULT_REGION,
    AWS_PROFILE: env.AWS_PROFILE,
  };
}

async function runLocal(dep, sink) {
  for (const step of ['provision', 'configure', 'build', 'deploy']) {
    if (process.env.DRY_RUN === '1') {
      sink(`### STAGE: ${step}\n[dry-run] ${step} completed (target=${target()}).\n`);
      if (step === 'deploy') sink(`APP_URL=http://localhost:${dep.node_port}\n`);
      await sleep(350);
      continue;
    }
    const result = await bash(
      pipelineVars(dep),
      `cd ${shellQuote(toShellPath(ROOT))} && bash ${shellQuote(`scripts/${step}.sh`)}`,
      { onOutput: sink, timeout: step === 'build' ? 30 * 60_000 : 15 * 60_000 },
    );
    if (result.code !== 0) {
      const reason = result.timedOut ? 'timed out' : `failed with exit code ${result.code}`;
      throw new Error(`Step "${step}" ${reason}.`);
    }
  }
}

async function run(id) {
  const dep = db.prepare('SELECT * FROM deployments WHERE id = ?').get(id);
  const sink = makeSink(id);
  try {
    if (!dep) throw new Error('Deployment record was not found.');
    await runLocal(dep, sink);
    // A dry run only simulates the pipeline: mark it as such and drop the placeholder URL.
    const simulated = process.env.DRY_RUN === '1';
    db.prepare("UPDATE deployments SET status = ?, app_url = CASE WHEN ? THEN NULL ELSE app_url END, finished_at = datetime('now') WHERE id = ?")
      .run(simulated ? 'simulated' : 'deployed', simulated ? 1 : 0, id);
  } catch (error) {
    sink(`\nERROR: ${error.message}\n`);
    db.prepare("UPDATE deployments SET status='failed', finished_at=datetime('now') WHERE id=?").run(id);
  }
}

// Deployments share a cluster and are deliberately serialized.
let queue = Promise.resolve();
export function startDeployment(id) {
  queue = queue.then(() => run(id));
  return queue;
}

async function kubectl(args) {
  const quotedArgs = args.map(shellQuote).join(' ');
  const command = target() === 'microk8s'
    ? `"\${MICROK8S_BIN:-/snap/bin/microk8s}" kubectl ${quotedArgs}`
    : `kubectl --kubeconfig "$DATA_DIR/_platform/kubeconfig" ${quotedArgs}`;
  const result = await bash(
    { DATA_DIR: toShellPath(DATA_DIR), MICROK8S_BIN: process.env.MICROK8S_BIN },
    command,
    { timeout: 30_000 },
  );
  if (result.code !== 0) throw new Error(redact(result.stderr.trim()) || `kubectl failed (exit ${result.code}).`);
  return result.stdout;
}

export async function liveState(dep) {
  if (process.env.DRY_RUN === '1') {
    return { replicas: dep.replicas, ready: dep.replicas, pods: [{ name: `${dep.name}-demo`, cpu: '3m', memory: '38Mi' }], note: 'simulated' };
  }
  const namespace = dep.environment;
  const deployment = JSON.parse(await kubectl(['get', 'deploy', dep.name, '-n', namespace, '-o', 'json']));
  const top = await kubectl(['top', 'pods', '-l', `app=${dep.name}`, '-n', namespace, '--no-headers']).catch(() => '');
  return {
    replicas: deployment.spec.replicas,
    ready: deployment.status.readyReplicas ?? 0,
    resources: deployment.spec.template.spec.containers[0].resources,
    pods: top.trim().split('\n').filter(Boolean).map((line) => {
      const [name, cpu, memory] = line.split(/\s+/);
      return { name, cpu, memory };
    }),
  };
}

export async function applyAction(dep, action) {
  if (dep.status !== 'deployed') throw new Error('Only a deployed application can be scaled.');
  if (action?.type !== 'scale' || !Number.isInteger(action.replicas) || action.replicas < 0 || action.replicas > 5) {
    throw new Error('Unsupported action. Only "scale" with 0-5 replicas is allowed.');
  }
  if (process.env.DRY_RUN !== '1') {
    await kubectl(['scale', `deploy/${dep.name}`, `--replicas=${action.replicas}`, '-n', dep.environment]);
  }
  db.prepare('UPDATE deployments SET replicas = ? WHERE id = ?').run(action.replicas, dep.id);
  db.prepare('INSERT INTO actions (deployment_id, type, detail) VALUES (?, ?, ?)')
    .run(dep.id, 'scale', `replicas ${dep.replicas} -> ${action.replicas}`);
}
