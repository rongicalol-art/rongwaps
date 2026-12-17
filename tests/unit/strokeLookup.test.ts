import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { lookupCharacterStrokes } from '../../src/services/contentPacks';

/** The writing screen downloads one small file per character it shows, not a shard of a dozen characters. */
let window: PropertyDescriptor | undefined;
before(() => {
  // A browser-like run (no disk shortcut), with the network replaced by the files in public/.
  window = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
});
after(() => {
  if (window) Object.defineProperty(globalThis, 'window', window); else Reflect.deleteProperty(globalThis, 'window');
});

test('looking up a character downloads its own file only', async (t) => {
  const requested: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const path = String(input).replace(/\?.*$/, '');
    requested.push(path);
    try {
      return new Response(new Uint8Array(await readFile(`public${path}`)), { headers: { 'Content-Type': 'application/json' } });
    } catch {
      return new Response('', { status: 404 });
    }
  });
  const strokes = await lookupCharacterStrokes('說');
  assert.equal(strokes?.strokes.length, 14);
  assert.deepEqual(Object.keys(strokes ?? {}).sort(), ['medians', 'strokes']);
  assert.equal(await lookupCharacterStrokes('𠀀'), null, 'not in the pack: null, so the screen falls back');
  // The manifest may be asked twice (saved copy, then the server's); no shard and no other character.
  assert.deepEqual([...new Set(requested)], ['/data/strokes/chars/manifest.json', '/data/strokes/chars/8aaa.json']);
});
