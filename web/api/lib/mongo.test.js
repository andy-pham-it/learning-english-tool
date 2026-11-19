import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getClient, getDb, _resetForTests } from './mongo.js';

test('getDb returns proenglish db when MONGODB_DB unset', async () => {
  _resetForTests();
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017';
  delete process.env.MONGODB_DB;
  const db = await getDb();
  assert.equal(db.databaseName, 'proenglish');
});

test('getClient returns same instance on repeated calls', async () => {
  _resetForTests();
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017';
  const c1 = await getClient();
  const c2 = await getClient();
  assert.equal(c1, c2);
});