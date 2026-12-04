import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';
import { startDeployment, applyAction, target } from './runner.js';
import { advise, explainError } from './ai.js';
import { verifyPassword, signToken, seedUsers, requireAuth } from './auth.js';
import { TEMPLATES, templateById } from './templates.js';
import { validateDeploymentInput } from './validation.js';

const app = express();
app.disable('x-powered-by');
// Trust proxy headers only when the app is behind a known reverse proxy that overwrites them.
app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false);
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'",
  });
  if (process.env.HTTPS_ONLY === '1' && _req.secure) {
    res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});
app.use(express.json({ limit: '50kb' }));

const PORT = Number(process.env.PORT || 4000);
if (!['microk8s', 'aws'].includes(process.env.TARGET || (process.env.MODE === 'aws' ? 'aws' : 'microk8s'))) throw new Error('TARGET must be microk8s or aws.');
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) throw new Error('PORT must be an integer between 1 and 65535.');

// Refuse unsafe public configurations before creating default users.
if (process.env.PUBLIC === '1') {
  const problems = [];
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32 || /change-this|dev-secret|password/i.test(process.env.AUTH_SECRET)) {
    problems.push('AUTH_SECRET must be a unique random value of at least 32 characters.');
  }
  if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 12) problems.push('ADMIN_PASSWORD must contain at least 12 characters.');
  if (!process.env.VIEWER_PASSWORD || process.env.VIEWER_PASSWORD.length < 12) problems.push('VIEWER_PASSWORD must contain at least 12 characters.');
  if ((process.env.ADMIN_USER || 'admin') === (process.env.VIEWER_USER || 'viewer')) problems.push('ADMIN_USER and VIEWER_USER must be different.');
  if (problems.length) {
    console.error('PUBLIC=1 but the setup is not safe:\n - ' + problems.join('\n - '));
    process.exit(1);
  }
}

seedUsers(db);
if (process.env.PUBLIC === '1') {
  const configuredAccounts = [
    { username: process.env.ADMIN_USER || 'admin', password: process.env.ADMIN_PASSWORD || '', role: 'admin' },
    { username: process.env.VIEWER_USER || 'viewer', password: process.env.VIEWER_PASSWORD || '', role: 'viewer' },
  ];
  const accountProblems = configuredAccounts.filter((account) => {
    const row = db.prepare('SELECT password_hash, role FROM users WHERE username = ?').get(account.username);
    return !row || row.role !== account.role || !verifyPassword(account.password, row.password_hash);
  });
  if (accountProblems.length) {
    console.error('PUBLIC=1 but the stored account hashes do not match the configured credentials. Reset the local demo database once or update the account passwords securely.');
    process.exit(1);
  }
}

// Mark any in-progress job interrupted by a process restart instead of polling forever.
db.prepare("UPDATE deployments SET status='failed', finished_at=datetime('now'), logs=substr(logs || char(10) || '[interrupted] API restarted while deployment was running.' , -1000000) WHERE status IN ('queued','provisioning','configuring','building','deploying')").run();

// In-memory login throttle. Keep proxy trust disabled unless a trusted proxy is configured.
const failures = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 8;
const MAX_TRACKED_IPS = 10_000;
const blocked = (ip) => {
  const entry = failures.get(ip);
  return Boolean(entry && entry.resetAt > Date.now() && entry.count >= MAX_FAILS);
};
function noteFailure(ip) {
  const now = Date.now();
  const entry = failures.get(ip);
  if (!entry || entry.resetAt <= now) {
    if (failures.size >= MAX_TRACKED_IPS) failures.clear();
    failures.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of failures) if (entry.resetAt <= now) failures.delete(ip);
}, WINDOW_MS).unref();


const getDep = (id) => db.prepare('SELECT * FROM deployments WHERE id = ?').get(id);
const FIELDS = 'id, name, repo_url, environment, replicas, template, status, stage, app_url, created_at, finished_at';

app.get('/api/health', (_req, res) => {
  try {
    db.prepare('SELECT 1').get();
    res.json({ status: 'ok', service: 'autodeployers-api' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

app.post('/api/login', (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (blocked(ip)) return res.status(429).json({ error: 'Too many failed sign-in attempts. Try again in 15 minutes.' });
  const username = String(req.body?.username || '').trim();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!username || username.length > 64 || password.length > 1024) {
    noteFailure(ip);
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!row || !verifyPassword(password, row.password_hash)) {
    noteFailure(ip);
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  failures.delete(ip);
  const token = signToken({ sub: row.id, username: row.username, role: row.role });
  res.json({ token, username: row.username, role: row.role });
});
app.get('/api/me', requireAuth(), (req, res) => res.json(req.user));

// Templates are public reference data; all operational endpoints require authentication.
app.get('/api/templates', (_req, res) => res.json(TEMPLATES));

app.post('/api/deployments', requireAuth('admin'), (req, res) => {
  const error = validateDeploymentInput(req.body);
  if (!error && req.body.template && !templateById(req.body.template)) return res.status(400).json({ error: 'Unknown template.' });
  if (error) return res.status(400).json({ error });
  const { name, repoUrl, environment, replicas, appPort = 3000, template = null } = req.body;
  const used = new Set(db.prepare('SELECT node_port FROM deployments WHERE node_port IS NOT NULL').pluck().all());
  let nodePort = 30100;
  while (used.has(nodePort)) nodePort += 1;
  if (nodePort > 30199) return res.status(409).json({ error: 'No free NodePorts left (limit: 100 deployment records). Clean up old deployments or expand the configured port range.' });

  const info = db.prepare(
    'INSERT INTO deployments (name, repo_url, environment, replicas, app_port, node_port, template) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(name, repoUrl, environment, Number(replicas), Number(appPort), nodePort, template);
  void startDeployment(info.lastInsertRowid);
  res.status(201).json(getDep(info.lastInsertRowid));
});

app.get('/api/deployments', requireAuth(), (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const environment = typeof req.query.environment === 'string' ? req.query.environment : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
  const clauses = [];
  const params = [];
  if (status) { clauses.push('status = ?'); params.push(status); }
  if (environment) { clauses.push('environment = ?'); params.push(environment); }
  if (q) { clauses.push('name LIKE ? ESCAPE \'\\\''); params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  res.json(db.prepare(`SELECT ${FIELDS} FROM deployments ${where} ORDER BY id DESC LIMIT 200`).all(...params));
});

app.get('/api/deployments/:id', requireAuth(), (req, res) => {
  const dep = getDep(req.params.id);
  return dep ? res.json(dep) : res.status(404).json({ error: 'Deployment not found.' });
});

app.get('/api/deployments/:id/actions', requireAuth(), (req, res) => {
  if (!getDep(req.params.id)) return res.status(404).json({ error: 'Deployment not found.' });
  res.json(db.prepare('SELECT type, detail, created_at FROM actions WHERE deployment_id = ? ORDER BY id DESC').all(req.params.id));
});

const withDep = (fn) => async (req, res) => {
  const dep = getDep(req.params.id);
  if (!dep) return res.status(404).json({ error: 'Deployment not found.' });
  try {
    res.json(await fn(dep, req));
  } catch (error) {
    console.error(`Deployment operation failed for ${dep.id}:`, error);
    res.status(502).json({ error: 'The operation failed. Check the deployment logs for details.' });
  }
};

app.post('/api/deployments/:id/advice', requireAuth(), withDep((dep) => advise(dep)));
app.post('/api/deployments/:id/explain', requireAuth(), withDep(async (dep) => ({ explanation: await explainError(dep) })));
app.post('/api/deployments/:id/apply', requireAuth('admin'), withDep(async (dep, req) => {
  await applyAction(dep, req.body);
  return getDep(dep.id);
}));

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'frontend', 'dist');
if (fs.existsSync(path.join(DIST, 'index.html'))) {
  app.use(express.static(DIST, { index: 'index.html', maxAge: '1h', immutable: false }));
  app.get(/^\/(?!api(?:\/|$)).*/, (_req, res) => res.sendFile(path.join(DIST, 'index.html')));
  console.log('Serving dashboard from frontend/dist');
}
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((err, _req, res, _next) => {
  const status = err.status === 413 ? 413 : 400;
  res.status(status).json({ error: status === 413 ? 'Request body is too large.' : 'Invalid request.' });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`API on :${PORT} (deployment=pipeline-scripts, target=${target()}, dry_run=${process.env.DRY_RUN === '1'})`);
});

function shutdown(signal) {
  console.log(`${signal} received; closing HTTP server and database.`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
