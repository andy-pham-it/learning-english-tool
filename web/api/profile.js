import { getDb } from '../api-lib/mongo.js';
import { authenticate } from '../api-lib/auth.js';
import { nodeJson } from '../api-lib/http.js';

const RANKS = [
  { name: 'Intern', minXP: 0 },
  { name: 'Junior Dev', minXP: 100 },
  { name: 'Mid-Level Dev', minXP: 300 },
  { name: 'Senior Dev', minXP: 700 },
  { name: 'Tech Lead', minXP: 1500 },
  { name: 'CTO', minXP: 3000 },
];

function getRank(xp) {
  let rank = RANKS[0].name;
  for (const r of RANKS) if (xp >= r.minXP) rank = r.name;
  return rank;
}

function strip(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return rest;
}

function defaultProfile(uid) {
  const today = new Date().toISOString().split('T')[0];
  return {
    uid,
    displayName: null,
    photoURL: null,
    xp: 0,
    rank: 'Intern',
    flashcardsStudied: 0,
    gamesPlayed: 0,
    bossWins: 0,
    speakingSessions: 0,
    streak: 0,
    lastActiveDate: today,
    lastSpeakDate: '',
  };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();
  const user = await authenticate(req);
  if (!user) return nodeJson(res, 401, { error: 'Unauthorized' });

  const db = await getDb();
  const col = db.collection('users');

  if (req.method === 'GET') {
    let doc = await col.findOne({ _id: user.uid });
    if (!doc) {
      const p = { _id: user.uid, ...defaultProfile(user.uid) };
      await col.insertOne(p);
      doc = p;
    }
    return nodeJson(res, 200, strip(doc));
  }

  if (req.method === 'POST') {
    const body = req.body || {};
    let doc = await col.findOne({ _id: user.uid });
    if (!doc) {
      const p = { _id: user.uid, ...defaultProfile(user.uid) };
      if (typeof body.displayName === 'string') p.displayName = body.displayName;
      if (typeof body.photoURL === 'string') p.photoURL = body.photoURL;
      await col.insertOne(p);
      doc = p;
    } else {
      const updates = {};
      if (typeof body.displayName === 'string') updates.displayName = body.displayName;
      if (typeof body.photoURL === 'string') updates.photoURL = body.photoURL;
      if (Object.keys(updates).length) {
        updates.updatedAt = new Date();
        await col.updateOne({ _id: user.uid }, { $set: updates });
        doc = { ...doc, ...updates };
      }
    }
    return nodeJson(res, 200, strip(doc));
  }

  return nodeJson(res, 405, { error: 'Method Not Allowed' });
}