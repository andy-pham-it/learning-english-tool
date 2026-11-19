import { getDb } from '../../api-lib/mongo.js';
import { authenticate } from '../../api-lib/auth.js';
import { nodeJson } from '../../api-lib/http.js';

const FIELD_MAP = { flashcard: 'flashcardsStudied', game: 'gamesPlayed', boss: 'bossWins', speaking: 'speakingSessions' };

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return nodeJson(res, 405, { error: 'Method Not Allowed' });
  const user = await authenticate(req);
  if (!user) return nodeJson(res, 401, { error: 'Unauthorized' });
  const type = (req.body || {}).type;
  const field = FIELD_MAP[type];
  if (!field) return nodeJson(res, 400, { error: 'invalid type' });

  const db = await getDb();
  const col = db.collection('users');
  const doc = await col.findOne({ _id: user.uid });
  if (!doc) return nodeJson(res, 404, { error: 'Profile not found' });

  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const updates = { [field]: (doc[field] || 0) + 1 };
  if (doc.lastActiveDate === yesterday) {
    updates.streak = (doc.streak || 0) + 1;
    updates.lastActiveDate = today;
  } else if (doc.lastActiveDate !== today) {
    updates.streak = 1;
    updates.lastActiveDate = today;
  }
  if (type === 'speaking') updates.lastSpeakDate = today;
  updates.updatedAt = new Date();
  await col.updateOne({ _id: user.uid }, { $set: updates });
  return nodeJson(res, 200, { ok: true });
}