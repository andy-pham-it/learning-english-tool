import { getDb } from '../lib/mongo.js';
import { authenticate } from '../lib/auth.js';
import { nodeJson } from '../lib/http.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return nodeJson(res, 405, { error: 'Method Not Allowed' });
  const user = await authenticate(req);
  if (!user) return nodeJson(res, 401, { error: 'Unauthorized' });

  const db = await getDb();
  const docs = await db.collection('dictionary_cache').find({}).toArray();
  const entries = docs.map((d) => {
    const { _id, ...rest } = d;
    return rest;
  });
  return nodeJson(res, 200, { entries });
}