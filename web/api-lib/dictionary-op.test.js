import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as validate from './validate.js';
import * as dictionaryOp from '../api/dictionary/[op].js';
const { sanitizeTranslateInput } = validate;
const { isPublicRoute, translate } = dictionaryOp;

// --- Step 1: validator ---
test('accepts text, defaults to=vi and from undefined', () => {
  assert.deepEqual(sanitizeTranslateInput({ text: '  hello  ' }), {
    ok: true, text: 'hello', to: 'vi', from: undefined,
  });
});

test('rejects empty and 2001-char text', () => {
  assert.equal(sanitizeTranslateInput({ text: '' }).ok, false);
  assert.equal(sanitizeTranslateInput({ text: 'a'.repeat(2001) }).ok, false);
  assert.equal(sanitizeTranslateInput({ text: 'a'.repeat(2000) }).ok, true);
});

test('strips control chars but keeps newlines', () => {
  assert.deepEqual(sanitizeTranslateInput({ text: 'a\u0000b\nc' }), {
    ok: true, text: 'ab\nc', to: 'vi', from: undefined,
  });
});

test('rejects invalid from/to', () => {
  assert.equal(sanitizeTranslateInput({ text: 'hi', from: 'fr' }).ok, false);
  assert.equal(sanitizeTranslateInput({ text: 'hi', to: 'fr' }).ok, false);
});

// --- Step 5: dispatcher and handler ---
test('isPublicRoute allows only translate and cache GET', () => {
  assert.equal(isPublicRoute('translate', 'POST'), true);
  assert.equal(isPublicRoute('cache', 'GET'), true);
  assert.equal(isPublicRoute('cache', 'POST'), false);
  assert.equal(isPublicRoute('entry', 'GET'), false);
  assert.equal(isPublicRoute('personal', 'GET'), false);
});

function fakeRes() {
  return {
    code: 0,
    body: null,
    status(s) { this.code = s; return this; },
    json(b) { this.body = b; return this; },
  };
}

function withFetch(fn, run) {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  globalThis.fetch = fn;
  return Promise.resolve(run()).finally(() => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  });
}

test('returns 502 when Gemini text is empty', async () => {
  await withFetch(async () => ({
    ok: true,
    json: async () => ({ candidates: [{ content: { parts: [{ text: '' }] } }] }),
  }), async () => {
    const res = fakeRes();
    await translate({ method: 'POST', body: { text: 'hello', to: 'vi' }, query: {} }, res, null, null);
    assert.equal(res.code, 502);
  });
});

test('translates using the fixed prompt', async () => {
  let url;
  let prompt;
  await withFetch(async (u, options) => {
    url = u;
    prompt = JSON.parse(options.body).contents[0].parts[0].text;
    return {
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: '{"translation":"xin chào"}' }] } }] }),
    };
  }, async () => {
    const res = fakeRes();
    await translate({ method: 'POST', body: { text: 'hello', to: 'vi' }, query: {} }, res, null, null);
    assert.equal(res.code, 200);
    assert.equal(res.body.translation, 'xin chào');
    assert.match(url, /gemini-3\.1-flash-lite/);
    assert.match(prompt, /hello/);
    assert.match(prompt, /Vietnamese/i);
  });
});

test('rejects empty and 2001-char text without calling fetch', async () => {
  let called = false;
  await withFetch(async () => { called = true; }, async () => {
    for (const body of [{ text: '' }, { text: 'a'.repeat(2001) }]) {
      const res = fakeRes();
      await translate({ method: 'POST', body, query: {} }, res, null, null);
      assert.equal(res.code, 400);
    }
    assert.equal(called, false);
  });
});
