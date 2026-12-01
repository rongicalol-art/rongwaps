import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const html = await readFile(resolve(root, 'dist/index.html'), 'utf8');
const entry = html.match(/<script[^>]+src="([^" ]+\.js)"/)?.[1];
assert.ok(entry, 'Build the production app before checking budgets.');
const preload = [...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g)].map((match) => match[1]);
const files = [...new Set([entry, ...preload])];
const sizes = await Promise.all(files.map(async (path) => ({ path, bytes: (await stat(resolve(root, `dist${path}`))).size })));
const total = sizes.reduce((sum, item) => sum + item.bytes, 0);
assert.ok(sizes[0].bytes <= 250_000, `Main entry exceeds 250 kB: ${sizes[0].bytes}`);
assert.ok(total <= 850_000, `Initial JS exceeds 850 kB: ${total}`);
const style = html.match(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/)?.[1];
assert.ok(style);
const css = (await stat(resolve(root, `dist${style}`))).size;
// 270 kB: dark mode and per-book tones (Oct 2026) moved theme colours into CSS.
// 275 kB: Book 1 exercise pages (Nov 2026, +1 kB). Deleting the unused old
// exercise kinds would win it back.
// 280 kB: the Nov 17 release batch (Book 2 audio and grammar, lesson pages,
// streak moment) together landed at 275.75 kB.
// 250 kB (Nov 24, at 233.7 kB): Huninn's rare-glyph slices moved to a stylesheet that loads
// after the first paint (-44 kB), and Tailwind scans only src/ (-4.5 kB).
assert.ok(css <= 250_000, `Critical CSS exceeds 250 kB: ${css}`);
const assets = await readdir(resolve(root, 'dist/assets'));
for (const worker of ['quizPlanner.worker-', 'dictionaryCommon.worker-']) {
  assert.ok(assets.some((file) => file.startsWith(worker)), `Missing production worker: ${worker}`);
}
assert.ok(!assets.some(file => file.startsWith('dictionarySearch.worker-')), 'The full dictionary index must stay on the server');
// Phones search only the common-words slice; keep it small enough for low-memory devices.
const commonWordsBytes = (await stat(resolve(root, 'dist/data/search/common-words.json.br'))).size;
assert.ok(commonWordsBytes <= 700_000, `Common words exceed 700 kB Brotli: ${commonWordsBytes}`);
const studyManifest = JSON.parse(await readFile(resolve(root, 'dist/data/study/manifest.json'), 'utf8'));
for (const part of studyManifest.parts) {
  const bytes = (await stat(resolve(root, `dist${part.path}.br`))).size;
  assert.ok(bytes <= 30_000, `Study part exceeds 30 kB Brotli: ${part.path} (${bytes})`);
}
for (const book of await readdir(resolve(root, 'dist/data/book-pages'), { withFileTypes: true })) {
  if (!book.isDirectory()) continue;
  for (const page of (await readdir(resolve(root, 'dist/data/book-pages', book.name))).filter((file) => file.endsWith('.webp'))) {
    const bytes = (await stat(resolve(root, 'dist/data/book-pages', book.name, page))).size;
    assert.ok(bytes <= 250_000, `Book page exceeds 250 kB: ${book.name}/${page} (${bytes})`);
  }
}
// Character pictures are drawn at 48 px (portraits) to 300 px (Mr. Wang): a full-size original is never needed.
const images = resolve(root, 'src/assets/images');
for (const folder of ['characters/portraits', 'characters/practice', 'grammar-practice']) {
  for (const image of (await readdir(resolve(images, folder))).filter((file) => file.endsWith('.webp'))) {
    const bytes = (await stat(resolve(images, folder, image))).size;
    assert.ok(bytes <= 100_000, `Character picture exceeds 100 kB: ${folder}/${image} (${bytes})`);
  }
}
const sw = await readFile(resolve(root, 'dist/sw.js'), 'utf8');
const precached = [...sw.matchAll(/\{url:"([^"]+)",revision:/g)].map((match) => match[1]);
assert.ok(precached.length > 0, 'Service-worker precache must contain the shell');
assert.equal(new Set(precached).size, precached.length, 'Service-worker precache must not repeat assets');
assert.ok(!precached.some((path) => /vendor-lottie|quizPlanner\.worker|dictionarySearch\.worker|dictionaryCommon\.worker/.test(path)), 'Unused animation and workers must load on demand');
const precacheBytes = (await Promise.all(precached.map((path) => stat(resolve(root, 'dist', path))))).reduce((sum, entry) => sum + entry.size, 0);
assert.ok(precacheBytes <= 1_300_000, `Shell precache exceeds 1300 kB: ${precacheBytes}`);
console.log(JSON.stringify({ mainEntryBytes: sizes[0].bytes, initialJsBytes: total, criticalCssBytes: css, precacheBytes, commonWordsBytes, budgets: 'pass' }, null, 2));
