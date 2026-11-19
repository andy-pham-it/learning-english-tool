import { getDb } from '../api-lib/mongo.js';
import { nodeJson } from '../api-lib/http.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return nodeJson(res, 405, { error: 'Method Not Allowed' });
  try {
    const db = await getDb();
    const docs = await db.collection('phrase_templates').find({}).toArray();
    const templates = docs.map(({ _id, ...rest }) => rest);
    return nodeJson(res, 200, { templates });
  } catch (err) {
    return nodeJson(res, 500, { error: 'Internal Server Error' });
  }
}