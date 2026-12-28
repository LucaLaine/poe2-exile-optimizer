import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { stamp } from '../scripts/stamp.mjs';

const dir = new URL('../site/', import.meta.url);
const files = readdirSync(dir);

test('a deploy versions every script, import and stylesheet address, all alike', () => {
  const seen = new Set();
  for (const f of files.filter((f) => /\.(js|html)$/.test(f))) {
    const out = stamp(readFileSync(new URL(f, dir), 'utf8'), 'abc123');
    // Any quoted local .js or .css name left without a version could be served from an old cache.
    assert.deepEqual(out.match(/['"](\.\/)?[\w-]+\.(js|css)['"]/g) ?? [], [], f);
    for (const [, name] of out.matchAll(/([\w-]+\.(?:js|css))\?v=abc123['"]/g)) seen.add(name);
  }
  assert.deepEqual([...seen].sort(), files.filter((f) => /\.(js|css)$/.test(f)).sort());
});
