// Singleton MongoDB client for Vercel serverless functions.
// Client is cached on globalThis so hot invocations reuse the connection.
import { MongoClient } from 'mongodb';

export async function getClient() {
  if (!globalThis.__mongoClient) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not configured.');
    globalThis.__mongoClient = new MongoClient(uri);
  }
  return globalThis.__mongoClient;
}

export async function getDb() {
  const client = await getClient();
  const name = process.env.MONGODB_DB || 'proenglish';
  return client.db(name);
}

export function _resetForTests() {
  globalThis.__mongoClient = undefined;
}