import { MongoClient } from 'mongodb';
import { PERSONAL_CHUNKS } from './seed-data/phrase-personal.data';

const uri = process.env['MONGODB_URI'];
if (!uri) {
  console.error('Missing MONGODB_URI.');
  process.exit(1);
}
const dbName = process.env['MONGODB_DB'] || 'proenglish';

async function main(): Promise<void> {
  const client = new MongoClient(uri as string);
  await client.connect();
  const col = client.db(dbName).collection('phrase_chunks');
  for (const d of PERSONAL_CHUNKS) {
    await col.replaceOne({ _id: d.id } as any, { ...d, _id: d.id } as any, { upsert: true });
  }
  console.log(`Seeded ${PERSONAL_CHUNKS.length} personal chunks into phrase_chunks`);
  await client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
