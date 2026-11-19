import { test } from 'node:test';
import assert from 'node:assert/strict';
import { issueHubToken, verifyHubToken } from './hub-jwt.js';

process.env.HUB_JWT_SECRET = 'test-secret-32-bytes-minimum-length!!';

test('issue returns a JWT string', () => {
  const tok = issueHubToken({ uid: 'hub-1', origin: 'https://hub.example' });
  assert.equal(typeof tok, 'string');
  assert.ok(tok.split('.').length === 3);
});

test('verify valid token returns payload', async () => {
  const tok = issueHubToken({ uid: 'hub-1', origin: 'https://hub.example' });
  const p = await verifyHubToken(tok);
  assert.equal(p.uid, 'hub-1');
  assert.equal(p.origin, 'https://hub.example');
});

test('verify tampered token returns null', async () => {
  const tok = issueHubToken({ uid: 'hub-1', origin: 'https://hub.example' });
  const tampered = tok.slice(0, -3) + 'xxx';
  const p = await verifyHubToken(tampered);
  assert.equal(p, null);
});

test('verify invalid token returns null', async () => {
  const p = await verifyHubToken('not.a.token');
  assert.equal(p, null);
});

test('verify expired token returns null', async () => {
  const tok = issueHubToken({ uid: 'hub-1', origin: 'https://hub.example' }, -10);
  const p = await verifyHubToken(tok);
  assert.equal(p, null);
});