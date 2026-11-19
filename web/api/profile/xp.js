import { getDb } from '../../api-lib/mongo.js';
import { authenticate } from '../../api-lib/auth.js';
import { nodeJson } from '../../api-lib/http.js';

const RANKS = [
  { name: 'Intern', minXP: 0 },
  { name: 'Junior Dev', minXP: 100 },
  { name: 'Mid-Level Dev', minXP: 300 },
  { name: 'Senior Dev', minXP: 700 },
  { name: 'Tech Lead', minXP: 1500 },
  { name: 'CTO', minXP: 3000 },
];
function getRank(xp) { let rank = RANKS[0].name; for (const r of RANKS) if (xp >= r.minXP) rank = r.name; return rank; }

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return nodeJson(res, 405, { error: 'Method Not Allowed' });
  const user = await authenticate(req);
  if (!user) return nodeJson(res, 401, { error: 'Unauthorized' });
  const amount = Number((req.body || {}).amount);
  if (!Number.isFinite(amount) || amount <= 0) return nodeJson(res, 400, { error: 'amount must be a positive number' });

  const db = await getDb();
  const col = db.collection('users');
  const doc = await col.findOne({ _id: user.uid });
  if (!doc) return nodeJson(res, 404, { error: 'Profile not found' });

  const newXP = (doc.xp || 0) + amount;
  const newRank = getRank(newXP);
  const updates = { xp: newXP, rank: newRank, updatedAt: new Date() };
  if (newRank !== doc.rank) updates.rank = newRank;
  await col.updateOne({ _id: user.uid }, { $set: updates });
  return nodeJson(res, 200, { ok: true });
}