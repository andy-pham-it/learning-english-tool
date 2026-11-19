import { getDb } from '../api-lib/mongo.js';
import { authenticate } from '../api-lib/auth.js';
import { nodeJson } from '../api-lib/http.js';

function emptyProgress(uid) {
  return {
    uid,
    masteredChunks: {},
    masteredTemplates: {},
    reviews: {},
    streak: { current: 0, lastDay: '' },
    totalPoints: 0,
  };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  const user = await authenticate(req);
  if (!user) return nodeJson(res, 401, { error: 'Unauthorized' });

  const db = await getDb();
  const col = db.collection('phrase_progress');

  if (req.method === 'GET') {
    let doc = await col.findOne({ _id: user.uid });
    if (!doc) {
      const p = { _id: user.uid, ...emptyProgress(user.uid) };
      await col.insertOne(p);
      doc = p;
    }
    const { _id, ...rest } = doc;
    return nodeJson(res, 200, { progress: rest });
  }

  if (req.method === 'PUT') {
    const body = req.body || {};
    const progress = body.progress;
    if (!progress || typeof progress !== 'object') return nodeJson(res, 400, { error: 'progress required' });
    const { _id, uid, updatedAt, ...safe } = progress;
    const doc = { _id: user.uid, ...safe, uid: user.uid, updatedAt: new Date() };
    await col.replaceOne({ _id: user.uid }, doc, { upsert: true });
    return nodeJson(res, 200, { ok: true });
  }

  return nodeJson(res, 405, { error: 'Method Not Allowed' });
}