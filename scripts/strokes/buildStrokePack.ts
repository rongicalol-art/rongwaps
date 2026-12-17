/**
 * `npm run strokes:pack` builds public/data/strokes/: how every course character is written, the Taiwan way.
 *
 * Two layouts of the same data, split by code point:
 *   - small/: 1024 shards of about 3 characters (4 kB gzipped). The writing screen downloads one per character it
 *     shows, so a 10-word session fetches about 80 kB instead of 250. One version for all of them, so the manifest
 *     stays small. More files would be smaller still, but local `wrangler dev` (the journeys) fails with
 *     `spawn EBADF` once the build passes about 10,000 files, and every file here has a .br copy in the build.
 *   - shard-*.json + manifest.json: 256 shards of about 11 characters (15 kB each). Kept for app versions from before
 *     small/ (open tabs, saved copies); remove once those are gone (expand, then contract).
 *
 * Two open sets, both under the Arphic Public License, in hanzi-writer's format:
 *   - AnimCJK's Taiwan set (graphicsZhHant.txt): the forms, stroke order and directions taught in Taiwan. Always wins.
 *   - hanzi-writer-data (mainland forms): only for characters AnimCJK does not have, and simplified ones.
 * Both downloads are pinned and checked, so the same inputs give the same files.
 * tests/content/strokePack.test.ts compares the result with Taiwan's official stroke sequences.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { getBreakdownShard, smallStrokeShardFile } from '../../src/utils/packValidators';

const ANIMCJK = {
  url: 'https://raw.githubusercontent.com/parsimonhi/animCJK/5bcfadee2ecdea8f87bea22fef6985017b116191/graphicsZhHant.txt',
  sha256: '0ef2ff93d3b9724b6bb12d2d8c805bf075e911bd0c11e69b774339808e02c7c8',
};
const HANZI_WRITER = {
  url: 'https://registry.npmjs.org/hanzi-writer-data/-/hanzi-writer-data-2.0.1.tgz',
  sha256: '72baf3d82b114e60d6e40ea05f24d2262a05cd39d544e2f322ba2fceb7beff15',
};
const CACHE = resolve('output/strokes-sources');
const OUT = resolve('public/data/strokes');
const SHARD_COUNT = 256;
const SMALL_SHARD_COUNT = 1024;
const HANZI = /\p{Script=Han}/u;

interface Strokes { strokes: string[]; medians: number[][][] }
const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

async function download({ url, sha256 }: { url: string; sha256: string }): Promise<string> {
  const file = resolve(CACHE, `${sha256.slice(0, 12)}-${url.slice(url.lastIndexOf('/') + 1)}`);
  if (!existsSync(file)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  if (hash(readFileSync(file)) !== sha256) throw new Error(`${file} is not the pinned file`);
  return file;
}

function courseCharacters(): Set<string> {
  const chars = new Set<string>();
  for (const book of [1, 2, 3, 4]) {
    const pack = JSON.parse(readFileSync(`public/data/vocabulary/book-${book}.json`, 'utf8')) as { items: Array<{ traditional: string; simplified: string }> };
    for (const item of pack.items) for (const char of `${item.traditional}${item.simplified}`) if (HANZI.test(char)) chars.add(char);
  }
  return chars;
}

const taiwan = new Map<string, Strokes>();
for (const line of readFileSync(await download(ANIMCJK), 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const { character, strokes, medians } = JSON.parse(line) as Strokes & { character: string };
  if (HANZI.test(character)) taiwan.set(character, { strokes, medians });
}
const tarball = await download(HANZI_WRITER);
const unpacked = resolve(CACHE, 'hanzi-writer-data');
if (!existsSync(unpacked)) {
  mkdirSync(unpacked, { recursive: true });
  execFileSync('tar', ['xzf', tarball, '-C', unpacked]);
}
function mainland(char: string): Strokes | null {
  const file = resolve(unpacked, 'package', `${char}.json`);
  if (!existsSync(file)) return null;
  const { strokes, medians } = JSON.parse(readFileSync(file, 'utf8')) as Strokes;
  return { strokes, medians };
}

const shards: Array<Record<string, Strokes>> = Array.from({ length: SHARD_COUNT }, () => ({}));
const missing: string[] = [];
let fromMainland = 0;
for (const char of [...new Set([...courseCharacters(), ...taiwan.keys()])].sort()) {
  const own = taiwan.get(char);
  const data = own ?? mainland(char);
  if (!data) { missing.push(char); continue; }
  if (!own) fromMainland += 1;
  shards[getBreakdownShard(char, SHARD_COUNT)][char] = data;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const entries = shards.map((items, shard) => {
  const name = `shard-${String(shard).padStart(3, '0')}.json`;
  const text = `${JSON.stringify({ schemaVersion: 1, shard, count: Object.keys(items).length, items })}\n`;
  writeFileSync(resolve(OUT, name), text);
  return { shard, count: Object.keys(items).length, path: `/data/strokes/${name}`, sha256: hash(text), bytes: Buffer.byteLength(text) };
});
const totalCount = entries.reduce((sum, entry) => sum + entry.count, 0);

const small: Array<Record<string, Strokes>> = Array.from({ length: SMALL_SHARD_COUNT }, () => ({}));
for (const items of shards) for (const [char, data] of Object.entries(items)) small[getBreakdownShard(char, SMALL_SHARD_COUNT)][char] = data;
mkdirSync(resolve(OUT, 'small'), { recursive: true });
const smallHashes = small.map((items, shard) => {
  const text = `${JSON.stringify({ schemaVersion: 1, shard, count: Object.keys(items).length, items })}\n`;
  writeFileSync(resolve(OUT, 'small', smallStrokeShardFile(shard)), text);
  return hash(text);
});
writeFileSync(resolve(OUT, 'small', 'manifest.json'), `${JSON.stringify({
  schemaVersion: 1, version: hash(smallHashes.join('')), totalCount, shardCount: SMALL_SHARD_COUNT,
  shardStrategy: 'unicode-code-point-modulo', counts: small.map((items) => Object.keys(items).length),
})}\n`);
writeFileSync(resolve(OUT, 'manifest.json'), `${JSON.stringify({
  schemaVersion: 1,
  version: hash(entries.map((entry) => entry.sha256).join('')).slice(0, 16),
  totalCount, shardCount: SHARD_COUNT, shardStrategy: 'unicode-code-point-modulo', shards: entries,
}, null, 2)}\n`);
writeFileSync(resolve(OUT, 'NOTICE.txt'), `Stroke data for handwriting practice and stroke-order animation.

Selected and repackaged, outlines unchanged, from:
  AnimCJK, graphicsZhHant.txt: Copyright 2016-2026 FM&SH, https://github.com/parsimonhi/animCJK
  Hanzi Writer data 2.0.1 (from Make Me a Hanzi): https://github.com/chanind/hanzi-writer-data
Both derive from the Arphic PL KaitiM fonts, Copyright 1999 Arphic Technology Co., Ltd., and are distributed
under the Arphic Public License: ARPHICPL.TXT in this folder. Built by scripts/strokes/buildStrokePack.ts.
`);
writeFileSync(resolve(OUT, 'ARPHICPL.TXT'), readFileSync(resolve(unpacked, 'package/ARPHICPL.TXT')));
console.log(`Stroke pack: ${totalCount} characters (${fromMainland} not in the Taiwan set), ${(entries.reduce((sum, entry) => sum + entry.bytes, 0) / 1e6).toFixed(1)} MB. No data anywhere: ${missing.join('') || 'none'}`);
