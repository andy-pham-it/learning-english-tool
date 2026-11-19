import { MongoClient } from 'mongodb';
import { SEED_CHUNKS, SEED_TEMPLATES } from './seed-data/phrase-seed.data';

const uri = process.env['MONGODB_URI'];
if (!uri) {
  console.error('Missing MONGODB_URI.');
  process.exit(1);
}
const dbName = process.env['MONGODB_DB'] || 'proenglish';

async function seed<T extends { id: string }>(collectionName: string, docs: T[]): Promise<void> {
  const client = new MongoClient(uri as string);
  await client.connect();
  const col = client.db(dbName).collection(collectionName);
  for (const d of docs) {
    await col.replaceOne({ _id: d.id } as any, { ...d, _id: d.id } as any, { upsert: true });
  }
  console.log(`Seeded ${docs.length} docs into ${collectionName}`);
  await client.close();
}

async function main(): Promise<void> {
  await seed('phrase_chunks', SEED_CHUNKS as unknown as Array<{ id: string }>);
  await seed('phrase_templates', SEED_TEMPLATES as unknown as Array<{ id: string }>);
  console.log('Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});