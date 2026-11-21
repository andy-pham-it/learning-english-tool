import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(resolve(__dirname, '../manifest.json'), 'utf8'));

test('manifest content scripts are loaded as ES modules', () => {
  assert.ok(Array.isArray(manifest.content_scripts));
  for (const cs of manifest.content_scripts) {
    assert.equal(
      cs.type,
      'module',
      `content script ${cs.js?.join(', ')} must declare "type": "module" so Vite's ES imports run`,
    );
  }
});
