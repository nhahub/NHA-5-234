import crypto from 'node:crypto';

// Passwords use salted scrypt hashes. API tokens are short-lived HMAC-signed values.
const SECRET = process.env.AUTH_SECRET || 'dev-secret-change-me';
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const HASH_BYTES = 64;

export function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 1) throw new TypeError('Password is required.');
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, HASH_BYTES).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const [salt, hash, extra] = stored.split(':');
  if (extra !== undefined || !/^[a-f0-9]{32}$/i.test(salt || '') || !/^[a-f0-9]{128}$/i.test(hash || '')) return false;
  const check = crypto.scryptSync(password, salt, HASH_BYTES).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(check, 'hex'));
}

function b64url(buf) {
  return Buffer.from(buf).toString('base64url');
}

export function signToken(payload) {
  const body = b64url(JSON.stringify({ ...payload, exp: Date.now() + TOKEN_TTL_MS }));
  const sig = b64url(crypto.createHmac('sha256', SECRET).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyToken(token) {
  if (typeof token !== 'string' || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  try {
    const expected = b64url(crypto.createHmac('sha256', SECRET).update(body).digest());
    const actualBuffer = Buffer.from(sig);
    const expectedBuffer = Buffer.from(expected);
    if (actualBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) return null;

    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!Number.isFinite(payload.exp) || payload.exp <= Date.now()) return null;
    if (!Number.isInteger(payload.sub) || !['admin', 'viewer'].includes(payload.role)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function seedUsers(db) {
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (count > 0) return;

  const admin = { user: process.env.ADMIN_USER || 'admin', pass: process.env.ADMIN_PASSWORD || 'admin123' };
  const viewer = { user: process.env.VIEWER_USER || 'viewer', pass: process.env.VIEWER_PASSWORD || 'viewer123' };
  if (admin.user === viewer.user) throw new Error('ADMIN_USER and VIEWER_USER must be different.');

  const insert = db.prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)');
  const createUsers = db.transaction(() => {
    insert.run(admin.user, hashPassword(admin.pass), 'admin');
    insert.run(viewer.user, hashPassword(viewer.pass), 'viewer');
  });
  createUsers();
  console.log(`Created admin and viewer accounts from environment configuration (${admin.user}, ${viewer.user}).`);
}

export function requireAuth(role) {
  return (req, res, next) => {
    const authorization = req.headers.authorization || '';
    const match = authorization.match(/^Bearer\s+([^\s]+)$/i);
    const user = match ? verifyToken(match[1]) : null;
    if (!user) return res.status(401).json({ error: 'Sign in required or session expired.' });
    if (role && user.role !== role) return res.status(403).json({ error: `This action needs the ${role} role.` });
    req.user = user;
    next();
  };
}
