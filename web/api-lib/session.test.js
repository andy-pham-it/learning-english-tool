import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/hub/session.js';

process.env.HUB_JWT_SECRET = 'test-secret-32-bytes-minimum-length!!';
process.env.ALLOWED_HUB_ORIGINS = 'https://hub.example';

function mockRes() {
  const res = { statusCode: 200, body: null, headers: {} };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  res.end = () => res;
  return res;
}

test('valid origin + uid -> 200 token', async () => {
  const req = { method: 'POST', headers: { origin: 'https://hub.example' }, body: { uid: 'hub-1' } };
  const res = mockRes();
  await handler(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(typeof res.body.token, 'string');
  assert.equal(res.body.expiresIn, 3600);
});

test('unknown origin -> 403', async () => {
  const req = { method: 'POST', headers: { origin: 'https://evil.example' }, body: { uid: 'hub-1' } };
  const res = mockRes();
  await handler(req, res);
  assert.equal(res.statusCode, 403);
});

test('missing uid -> 400', async () => {
  const req = { method: 'POST', headers: { origin: 'https://hub.example' }, body: {} };
  const res = mockRes();
  await handler(req, res);
  assert.equal(res.statusCode, 400);
});

test('non-POST -> 405', async () => {
  const req = { method: 'GET', headers: { origin: 'https://hub.example' }, body: {} };
  const res = mockRes();
  await handler(req, res);
  assert.equal(res.statusCode, 405);
});