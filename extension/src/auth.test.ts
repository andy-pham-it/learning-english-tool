import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenIsFresh } from './auth';

test('token older than 50 minutes is treated as absent', () => {
  assert.equal(tokenIsFresh(Date.now() - 51 * 60 * 1000), false);
  assert.equal(tokenIsFresh(Date.now() - 10 * 60 * 1000), true);
});
