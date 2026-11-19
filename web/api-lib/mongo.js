// Singleton MongoDB client for Vercel serverless functions.
// Client is cached on globalThis so hot invocations reuse the connection.
// (No explicit connect() is cached: the driver auto-connects per operation,
//  so a transient connection failure is not permanently poisoned in the cache.)
import { MongoClient } from 'mongodb';

export async function getClient() {
  if (!globalThis.__mongoClient) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not configured.');
    globalThis.__mongoClient = new MongoClient(uri, {
      connectTimeoutMS: 10000,
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: 10,
    });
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