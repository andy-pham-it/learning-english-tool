// One-time migration: Firestore phrase content collections -> MongoDB Atlas.
// Usage:
//   GOOGLE_APPLICATION_CREDENTIALS=... MONGODB_URI=... node scripts/migrate-phrase-content-firestore-to-mongo.mjs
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
  return v;
}

function convert(obj) {
  if (Array.isArray(obj)) return obj.map(convert);
  if (obj && typeof obj === 'object' && !(obj instanceof Date) && typeof obj.toDate !== 'function') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) out[k] = convert(toDate(v));
    return out;
  }
  return toDate(obj);
}

async function migrateCollection(name) {
  const snap = await fsDb.collection(name).get();
  const col = client.db(dbName).collection(name);
  let n = 0;
  for (const d of snap.docs) {
    const data = convert(d.data());
    // Keep the Firestore document id as Mongo _id; preserve the `id` field
    // that the Angular models and API responses already use.
    const doc = { ...data, _id: d.id };
    if (doc.id === undefined) doc.id = d.id;
    await col.replaceOne({ _id: d.id }, doc, { upsert: true });
    n++;
  }
  console.log(`Migrated ${n} docs into ${name}`);
  return n;
}

async function main() {
  await client.connect();
  for (const name of ['phrase_chunks', 'phrase_templates', 'phrase_scenarios']) {
    await migrateCollection(name);
  }
  await client.close();
  console.log('Phrase content migration complete.');
}

main().catch((err) => { console.error(err); process.exit(1); });
