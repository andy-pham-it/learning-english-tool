// One-time migration: Hub sub-app localStorage vocabulary -> MongoDB Atlas.
// Usage (from web/):
//   MONGODB_URI=mongodb+srv://... MONGODB_DB=proenglish \
//   node scripts/migrate-hub-vocab.mjs <path-to-hub-vocab.json> <firebase-uid>
//
// Input JSON shape: { [word]: { note?: string, savedAt?: number(ms) } }
// Definition is looked up from dictionary_cache by word (lowercased) so the
// main app's /dictionary page shows a full entry; if not found, a minimal
// result { word, note, timestamp } is stored.
import { MongoClient } from 'mongodb';
import { readFileSync } from 'node:fs';

const file = process.argv[2];
const uid = process.argv[3];
const mongoUri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'proenglish';
if (!file || !uid || !mongoUri) {
  console.error('Usage: MONGODB_URI=... [MONGODB_DB=...] node migrate-hub-vocab.mjs <vocab.json> <firebase-uid>');
  process.exit(1);
}

const raw = JSON.parse(readFileSync(file, 'utf8'));
const client = new MongoClient(mongoUri);

async function main() {
  await client.connect();
  const db = client.db(dbName);
  const entries = db.collection('dictionary_entries');
  const cache = db.collection('dictionary_cache');
  let n = 0, withDef = 0;
  for (const [wordKey, item] of Object.entries(raw)) {
    const word = String(wordKey).trim().toLowerCase();
    if (!word) continue;
    const savedAt = Number(item?.savedAt);
    const timestamp = Number.isFinite(savedAt) && savedAt > 0 ? new Date(savedAt) : new Date();
    const cached = await cache.findOne({ _id: word });
    const result = cached
      ? (() => { const { _id, ...rest } = cached; return { ...rest, word, note: item?.note ?? rest.note ?? '' }; })()
      : { word, note: item?.note ?? '', timestamp };
    if (cached) withDef++;
    await entries.replaceOne(
      { uid, word },
      { uid, word, result, timestamp },
      { upsert: true }
    );
    n++;
  }
  console.log(`Migrated ${n} Hub vocabulary words into dictionary_entries (${withDef} with cached definition).`);
  await client.close();
}

main().catch((err) => { console.error(err); process.exit(1); });
