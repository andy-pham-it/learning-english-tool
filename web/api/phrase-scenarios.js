import { getDb } from '../api-lib/mongo.js';
import { nodeJson } from '../api-lib/http.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return nodeJson(res, 405, { error: 'Method Not Allowed' });
  try {
    const db = await getDb();
    const docs = await db.collection('phrase_scenarios').find({}).toArray();
    let version = 0;
    const scenarios = [];
    for (const d of docs) {
      if (d._id === 'meta' || d.id === 'meta') {
        version = d.version ?? 0;
        continue;
      }
      const { _id, ...rest } = d;
      scenarios.push(rest);
    }
    return nodeJson(res, 200, { scenarios, version });
  } catch (err) {
    return nodeJson(res, 500, { error: 'Internal Server Error' });
  }
}