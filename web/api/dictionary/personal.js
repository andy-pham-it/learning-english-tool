import { getDb } from '../lib/mongo.js';
import { authenticate } from '../lib/auth.js';
import { nodeJson } from '../lib/http.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  const user = await authenticate(req);
  if (!user) return nodeJson(res, 401, { error: 'Unauthorized' });

  const db = await getDb();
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