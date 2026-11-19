import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authenticate } from './auth.js';
import { issueHubToken } from './hub-jwt.js';

process.env.HUB_JWT_SECRET = 'test-secret-32-bytes-minimum-length!!';

function reqWith(token) {
  return { headers: { authorization: token ? `Bearer ${token}` : '' } };
}

test('authenticate returns null without bearer', async () => {
  const r = await authenticate({ headers: {} });
  assert.equal(r, null);
});

test('authenticate returns null for invalid token', async () => {
  const r = await authenticate(reqWith('not.a.token'));
  assert.equal(r, null);
});

test('authenticate returns hub source for hub jwt', async () => {
  const tok = issueHubToken({ uid: 'hub-42', origin: 'https://hub.example' });
  const r = await authenticate(reqWith(tok));
  assert.equal(r.uid, 'hub-42');
  assert.equal(r.source, 'hub');
});