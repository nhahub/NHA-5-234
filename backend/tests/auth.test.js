import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.AUTH_SECRET = 'test-secret-with-at-least-thirty-two-characters';
const { hashPassword, verifyPassword, signToken, verifyToken } = await import('../auth.js');

test('password hashes are salted and verify only the correct password', () => {
  const first = hashPassword('a-strong-test-password');
  const second = hashPassword('a-strong-test-password');
  assert.notEqual(first, second);
  assert.equal(verifyPassword('a-strong-test-password', first), true);
  assert.equal(verifyPassword('wrong-password', first), false);
});

test('malformed password hashes are rejected safely', () => {
  assert.equal(verifyPassword('anything', 'not-a-valid-hash'), false);
  assert.equal(verifyPassword('anything', null), false);
});

test('signed tokens verify and tampering is rejected', () => {
  const token = signToken({ sub: 1, username: 'admin', role: 'admin' });
  assert.equal(verifyToken(token)?.username, 'admin');
  assert.equal(verifyToken(`${token}x`), null);
  assert.equal(verifyToken('not-a-token'), null);
});

test('expired tokens are rejected', () => {
  const body = Buffer.from(JSON.stringify({ sub: 1, username: 'admin', role: 'admin', exp: Date.now() - 1000 })).toString('base64url');
  const signature = crypto.createHmac('sha256', process.env.AUTH_SECRET).update(body).digest('base64url');
  assert.equal(verifyToken(`${body}.${signature}`), null);
});
