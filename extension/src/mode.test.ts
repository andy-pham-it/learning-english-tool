import test from 'node:test';
import assert from 'node:assert/strict';
import { decideMode } from './mode';

test('decideMode returns define only for a signed-in single word', () => {
  assert.equal(decideMode('serendipity', true), 'define');
  assert.equal(decideMode('serendipity', false), 'translate');
  assert.equal(decideMode('a wonderful sentence', true), 'translate');
});
