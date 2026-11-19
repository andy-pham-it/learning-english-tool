import { getDb } from '../lib/mongo.js';
import { authenticate } from '../lib/auth.js';
import { nodeJson } from '../lib/http.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return nodeJson(res, 405, { error: 'Method Not Allowed' });
  const user = await authenticate(req);
  if (!user) return nodeJson(res, 401, { error: 'Unauthorized' });

  const limitCount = Math.min(Number(req.query?.limit || 50) || 50, 200);
  const db = await getDb();
  const docs = await db.collection('dictionary_entries')
    .find({ uid: user.uid })
    .sort({ timestamp: -1 })
    .limit(limitCount)
    .toArray();
  const words = docs.map((d) => (d.result ? d.result : d));
  // Return saved words as array of results (matching original getSavedWords -> d.data())
  return nodeJson(res, 200, { words: docs.map((d) => d.result ?? d) });
}