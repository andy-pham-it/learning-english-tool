import { getDb } from '../lib/mongo.js';
import { authenticate } from '../lib/auth.js';
import { nodeJson } from '../lib/http.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  const user = await authenticate(req);
  if (!user) return nodeJson(res, 401, { error: 'Unauthorized' });

  const db = await getDb();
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