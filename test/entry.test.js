import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import forgeApi from '@forge/api';
import { defaultExport } from '../src/interop.js';

test('the real entry file loads and has every function the manifest names', async () => {
  const entry = await import('../src/index.js');
  const manifest = await readFile(new URL('../manifest.yml', import.meta.url), 'utf8');
  const handlers = [...manifest.matchAll(/handler: index\.(\w+)/g)].map((m) => m[1]);
  assert.ok(handlers.length >= 6);
  for (const name of handlers) assert.equal(typeof entry[name], 'function', name);
});

test('the Forge API object has what the adapters call', () => {
  const api = defaultExport(forgeApi);
  for (const name of ['fetch', 'asUser', 'asApp']) assert.equal(typeof api[name], 'function', name);
});
