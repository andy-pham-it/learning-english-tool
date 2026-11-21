import { getDb } from '../../api-lib/mongo.js';
import { authenticate } from '../../api-lib/auth.js';
import { nodeJson } from '../../api-lib/http.js';
import { sanitizeTranslateInput } from '../../api-lib/validate.js';

// Dynamic route for /api/dictionary/{entry|saved|personal|cache|translate}.
// Consolidated into one Vercel function to stay within the Hobby plan's
// 12-function limit while keeping the original client-facing paths.
export async function entry(req, res, user, db) {
  const col = db.collection('dictionary_entries');

  if (req.method === 'GET') {
    const word = String((req.query?.word ?? new URL(req.url, 'http://x').searchParams.get('word')) || '').trim().toLowerCase();
    if (!word) return nodeJson(res, 400, { error: 'word required' });
    const doc = await col.findOne({ uid: user.uid, word });
    if (!doc) return nodeJson(res, 404, { error: 'Not found' });
    if (doc.result && typeof doc.result === 'object') {
      return nodeJson(res, 200, doc.result);
    }
    const { _id, uid: u, word: w, ...rest } = doc;
    return nodeJson(res, 200, rest);
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    const word = String(body.word || '').trim().toLowerCase();
    if (!word) return nodeJson(res, 400, { error: 'word required' });
    const { word: _w, ...rest } = body;
    const result = body.result !== undefined ? body.result : rest;
    await col.replaceOne(
      { uid: user.uid, word },
      { uid: user.uid, word, result, timestamp: new Date() },
      { upsert: true }
    );
    return nodeJson(res, 200, { ok: true });
  }

  return nodeJson(res, 405, { error: 'Method Not Allowed' });
}

export async function saved(req, res, user, db) {
  if (req.method !== 'GET') return nodeJson(res, 405, { error: 'Method Not Allowed' });
  const limitCount = Math.min(Number(req.query?.limit || 50) || 50, 200);
  const docs = await db.collection('dictionary_entries')
    .find({ uid: user.uid })
    .sort({ timestamp: -1 })
    .limit(limitCount)
    .toArray();
  return nodeJson(res, 200, { words: docs.map((d) => d.result ?? d) });
}

export async function personal(req, res, user, db) {
  const col = db.collection('user_vocabulary');

  if (req.method === 'GET') {
    const docs = await col.find({ uid: user.uid }).toArray();
    const words = docs.map((d) => (d.word || d._id)).map((w) => String(w).toLowerCase());
    return nodeJson(res, 200, { words });
  }

  if (req.method === 'POST') {
    const word = String((req.body || {}).word || '').trim().toLowerCase();
    if (!word) return nodeJson(res, 400, { error: 'word required' });
    await col.replaceOne({ uid: user.uid, word }, { uid: user.uid, word, timestamp: new Date() }, { upsert: true });
    return nodeJson(res, 200, { ok: true });
  }

  return nodeJson(res, 405, { error: 'Method Not Allowed' });
}

export async function cache(req, res, user, db) {
  const col = db.collection('dictionary_cache');

  if (req.method === 'GET') {
    const docs = await col.find({}).toArray();
    const entries = docs.map((d) => {
      const { _id, ...rest } = d;
      return rest;
    });
    return nodeJson(res, 200, { entries });
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    const word = String(body.word || '').trim().toLowerCase();
    if (!word) return nodeJson(res, 400, { error: 'word required' });
    const result = body.result !== undefined ? body.result : {};
    const { _id, ...rest } = result;
    await col.replaceOne(
      { _id: word },
      { _id: word, word, ...rest, timestamp: new Date() },
      { upsert: true }
    );
    return nodeJson(res, 200, { ok: true });
  }

  return nodeJson(res, 405, { error: 'Method Not Allowed' });
}

// Stateless translation via Gemini. No DB, no auth — no data is persisted.
export async function translate(req, res, _user, _db) {
  if (req.method !== 'POST') return nodeJson(res, 405, { error: 'Method Not Allowed' });
  const parsed = sanitizeTranslateInput(req.body || {});
  if (!parsed.ok) return nodeJson(res, 400, { error: 'text must be 1-2000 characters' });

  const { text, from, to } = parsed;
  const label = to === 'vi' ? 'Vietnamese' : 'English';
  const source = from ? ` from ${from === 'vi' ? 'Vietnamese' : 'English'}` : '';
  const prompt = `Translate the following text${source} between English and Vietnamese. Return ONLY the translation, no explanation, no quotes. Target language: ${label}. Text: ${text}`;

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return nodeJson(res, 502, { error: 'Upstream service error. Please try again.' });
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 2048 },
      }),
    });
    if (!response.ok) return nodeJson(res, 502, { error: 'Upstream service error. Please try again.' });
    const data = await response.json();
    const parts = data.candidates?.[0]?.content?.parts || [];
    let translation = parts.map((p) => p.text).join('').trim();
    // Some Gemini outputs wrap the answer in JSON; unwrap a `translation` field.
    if (translation.startsWith('{')) {
      let parsedJson;
      try {
        parsedJson = JSON.parse(translation);
      } catch {
        return nodeJson(res, 502, { error: 'Upstream service returned an invalid response.' });
      }
      if (typeof parsedJson.translation === 'string') translation = parsedJson.translation;
    }
    if (!translation) return nodeJson(res, 502, { error: 'Upstream service returned no data.' });
    if (translation.startsWith('"') && translation.endsWith('"')) {
      translation = translation.slice(1, -1).trim();
    }
    return nodeJson(res, 200, { translation });
  } catch (err) {
    console.error('Handler error (translate):', err.message);
    return nodeJson(res, 500, { error: 'Internal Server Error' });
  }
}

export function isPublicRoute(op, method) {
  return (op === 'translate' && method === 'POST') || (op === 'cache' && method === 'GET');
}

const ROUTES = { entry, saved, personal, cache, translate };

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  const op = String(req.query?.op || '');
  const route = ROUTES[op];
  if (!route) return nodeJson(res, 404, { error: 'Not found' });

  let user = null;
  if (!isPublicRoute(op, req.method)) {
    user = await authenticate(req);
    if (!user) return nodeJson(res, 401, { error: 'Unauthorized' });
  }

  const db = op === 'translate' ? null : await getDb();
  return route(req, res, user, db);
}
