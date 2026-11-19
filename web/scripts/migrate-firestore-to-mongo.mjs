// One-time migration: Firestore -> MongoDB Atlas.
// Usage:
//   GOOGLE_APPLICATION_CREDENTIALS=... MONGODB_URI=... node scripts/migrate-firestore-to-mongo.mjs
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { MongoClient } from 'mongodb';

const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
const mongoUri = process.env.MONGODB_URI;
if (!credPath || !mongoUri) {
  console.error('Missing GOOGLE_APPLICATION_CREDENTIALS or MONGODB_URI.');
  process.exit(1);
}
const dbName = process.env.MONGODB_DB || 'proenglish';

initializeApp({ credential: cert(credPath) });
const fsDb = getFirestore();
const client = new MongoClient(mongoUri);

function toDate(v) {
  if (v && typeof v.toDate === 'function') return v.toDate();
  if (v instanceof Date) return v;
  return v;
}

function convert(obj) {
  if (Array.isArray(obj)) return obj.map(convert);
  if (obj && typeof obj === 'object' && !(obj instanceof Date)) {
    const out = {};
    for (const [k, v] of Object.entries(obj)) out[k] = convert(toDate(v));
    return out;
  }
  return obj;
}

async function main() {
  await client.connect();
  const db = client.db(dbName);

  // users
  const usersSnap = await fsDb.collection('users').get();
  let n = 0;
  for (const d of usersSnap.docs) {
    const data = convert(d.data());
    await db.collection('users').replaceOne({ _id: d.id }, { _id: d.id, ...data }, { upsert: true });
    n++;
  }
  console.log(`Migrated ${n} users`);

  // users/{uid}/dictionary + vocabulary
  let dictN = 0, vocabN = 0;
  for (const u of usersSnap.docs) {
    const uid = u.id;
    const dictSnap = await fsDb.collection('users').doc(uid).collection('dictionary').get();
    for (const d of dictSnap.docs) {
      const data = convert(d.data());
      await db.collection('dictionary_entries').replaceOne(
        { uid, word: d.id.toLowerCase() },
        { uid, word: d.id.toLowerCase(), result: data, timestamp: toDate(data.timestamp) || new Date() },
        { upsert: true }
      );
      dictN++;
    }
    const vocabSnap = await fsDb.collection('users').doc(uid).collection('vocabulary').get();
    for (const d of vocabSnap.docs) {
      const data = convert(d.data());
      await db.collection('user_vocabulary').replaceOne(
        { uid, word: d.id.toLowerCase() },
        { uid, word: d.id.toLowerCase(), timestamp: toDate(data.timestamp) || new Date() },
        { upsert: true }
      );
      vocabN++;
    }
  }
  console.log(`Migrated ${dictN} dictionary entries, ${vocabN} vocabulary words`);

  // phrase_progress
  const ppSnap = await fsDb.collection('phrase_progress').get();
  let ppN = 0;
  for (const d of ppSnap.docs) {
    const data = convert(d.data());
    await db.collection('phrase_progress').replaceOne({ _id: d.id }, { _id: d.id, ...data }, { upsert: true });
    ppN++;
  }
  console.log(`Migrated ${ppN} phrase_progress docs`);

  // shared dictionary cache
  const sharedSnap = await fsDb.collection('dictionary').get();
  let shN = 0;
  for (const d of sharedSnap.docs) {
    const data = convert(d.data());
    await db.collection('dictionary_cache').replaceOne({ _id: d.id.toLowerCase() }, { _id: d.id.toLowerCase(), word: d.id.toLowerCase(), ...data }, { upsert: true });
    shN++;
  }
  console.log(`Migrated ${shN} shared dictionary cache entries`);

  await client.close();
  console.log('Migration complete.');
}

main().catch((err) => { console.error(err); process.exit(1); });