import { getDb } from '../../api-lib/mongo.js';
import { authenticate } from '../../api-lib/auth.js';
import { nodeJson } from '../../api-lib/http.js';

// Dynamic route for /api/dictionary/{entry|saved|personal|cache}.
// Consolidated into one Vercel function to stay within the Hobby plan's
// 12-function limit while keeping the original client-facing paths.
async function entry(req, res, user, db) {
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

async function saved(req, res, user, db) {
  if (req.method !== 'GET') return nodeJson(res, 405, { error: 'Method Not Allowed' });
  const limitCount = Math.min(Number(req.query?.limit || 50) || 50, 200);
  const docs = await db.collection('dictionary_entries')
    .find({ uid: user.uid })
    .sort({ timestamp: -1 })
    .limit(limitCount)
    .toArray();
  return nodeJson(res, 200, { words: docs.map((d) => d.result ?? d) });
}

async function personal(req, res, user, db) {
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

async function cache(req, res, user, db) {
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

const ROUTES = { entry, saved, personal, cache };

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  const op = String(req.query?.op || '');
  const route = ROUTES[op];
  if (!route) return nodeJson(res, 404, { error: 'Not found' });

  const user = await authenticate(req);
  if (!user) return nodeJson(res, 401, { error: 'Unauthorized' });

  const db = await getDb();
  return route(req, res, user, db);
}
