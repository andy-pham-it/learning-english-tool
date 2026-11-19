import { MongoClient } from 'mongodb';
import { SEED_CHUNKS } from './seed-data/phrase-seed.data';
import { SEED_SCENARIOS } from './seed-data/scenario-seed.data';
import type { Scenario } from '../src/app/sub-app/phrase-lab/models/scenario.model';

const uri = process.env['MONGODB_URI'];
if (!uri) {
  console.error('Missing MONGODB_URI.');
  process.exit(1);
}
const dbName = process.env['MONGODB_DB'] || 'proenglish';

function verifyChunkIds(): void {
  const known = new Set(SEED_CHUNKS.map((c) => c.id));
  const referenced = [...new Set(SEED_SCENARIOS.flatMap((s) => s.turns.flatMap((t) => t.answers.flatMap((a) => a.ids))))];
  const missing = referenced.filter((id) => !known.has(id));
  if (missing.length > 0) {
    console.error(`Missing chunk IDs in SEED_CHUNKS: ${missing.join(', ')}`);
    process.exit(1);
  }
  console.log(`Verified ${referenced.length} referenced chunk IDs.`);
}

async function main(): Promise<void> {
  verifyChunkIds();
  if (SEED_SCENARIOS.length < 20) {
    console.error(`Need at least 20 scenarios, got ${SEED_SCENARIOS.length}.`);
    process.exit(1);
  }
  const client = new MongoClient(uri as string);
  await client.connect();
  const db = client.db(dbName);
  const col = db.collection('phrase_scenarios');
  for (const s of SEED_SCENARIOS) {
    await col.replaceOne({ _id: s.id } as any, { ...s, _id: s.id } as any, { upsert: true });
  }
  await col.replaceOne({ _id: 'meta' } as any, { _id: 'meta', version: Date.now() } as any, { upsert: true });
  console.log(`Done. Seeded ${SEED_SCENARIOS.length} scenarios + meta version.`);
  await client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});