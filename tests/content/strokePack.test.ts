import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readJson, readSource } from '../acceptance_helpers';
import { PACK_CONFIGS } from '../../src/services/contentPackConfigs';
import type { CharacterStrokes, GenericContentManifest, StrokePack } from '../../src/services/contentPacks';

const manifest = readJson<GenericContentManifest>('public/data/strokes/manifest.json');
const config = PACK_CONFIGS.strokes;
const pack = new Map<string, CharacterStrokes>();
for (const part of config.getParts(manifest)) {
  const shard = JSON.parse(readSource(`public${part.path}`)) as StrokePack;
  for (const [char, strokes] of Object.entries(shard.items)) pack.set(char, strokes);
}
const official = readJson<{ sequences: Record<string, string> }>('content/strokes/taiwanStrokeSequences.json').sequences;

/**
 * Course characters whose stroke count still differs from Taiwan's official one. Only ever shorten these lists.
 * 礻 and 衤: both open sets write the top as one stroke, the official count has two; the shape is the same.
 * 毒: the official list counts 母, the Taiwan font and our data draw 毋.
 */
const SAME_SHAPE = '初社祕祖祝神禍福禮衫被裙補裡複褲襪襯視毒';
/** Not in the Taiwan set yet, so still the mainland form (short 艹, 辶, 阝 and the like). */
const MAINLAND_FORM = '嫂幕慕擲檬漠璃瓷芝荷菲蓄蓮薩薪薯袍袖迫逃透途遵郎陳陶隧魅';

test('stroke pack: shards match the manifest', () => {
  assert.equal(config.validateManifest(manifest), true);
  for (const part of config.getParts(manifest)) {
    const text = readFileSync(`public${part.path}`, 'utf8');
    assert.equal(createHash('sha256').update(text).digest('hex'), part.sha256, part.path);
    assert.equal(config.validatePack(JSON.parse(text), part, manifest), true, part.path);
  }
});

test('stroke pack: every character in the books can be written', () => {
  const missing = new Set<string>();
  for (const book of [1, 2, 3, 4]) {
    for (const item of readJson<{ items: Array<{ traditional: string; simplified: string }> }>(`public/data/vocabulary/book-${book}.json`).items) {
      for (const char of `${item.traditional}${item.simplified}`) if (/\p{Script=Han}/u.test(char) && !pack.has(char)) missing.add(char);
      for (const char of item.traditional) if (/\p{Script=Han}/u.test(char)) assert.ok(official[char], `${char}: no official Taiwan sequence (content/strokes/taiwanStrokeSequences.json)`);
    }
  }
  assert.deepEqual([...missing], [], 'run npm run strokes:pack');
});

test('stroke pack: course characters have Taiwan\'s official number of strokes', () => {
  const different = Object.entries(official).filter(([char, sequence]) => pack.get(char)?.strokes.length !== sequence.length).map(([char]) => char);
  assert.deepEqual(different.sort(), [...SAME_SHAPE, ...MAINLAND_FORM].sort());
});

test('stroke pack: Taiwan forms and directions', () => {
  // Stroke 8 of 說 falls to the left and stroke 9 to the right (八); the mainland set has them the other way (丷).
  const way = (char: string, stroke: number) => { const line = pack.get(char)!.medians[stroke - 1]; return Math.sign(line.at(-1)![0] - line[0][0]); };
  assert.deepEqual([way('說', 8), way('說', 9)], [-1, 1]);
  assert.equal(pack.get('草')!.strokes.length, 10, '艹 has four strokes');
  for (const char of '嚐溼汙') assert.ok(pack.has(char));
});

test('stroke pack: the small shards hold the same characters as the shards', () => {
  const smallManifest = readJson<GenericContentManifest>('public/data/strokes/small/manifest.json');
  const smallConfig = PACK_CONFIGS['strokes-small'];
  assert.equal(smallConfig.validateManifest(smallManifest), true);
  const seen = new Map<string, CharacterStrokes>();
  const hashes: string[] = [];
  for (const part of smallConfig.getParts(smallManifest)) {
    const text = readFileSync(`public${part.path}`, 'utf8');
    hashes.push(createHash('sha256').update(text).digest('hex'));
    const shard = JSON.parse(text) as StrokePack;
    assert.equal(smallConfig.validatePack(shard, part, smallManifest), true, part.path);
    for (const [char, strokes] of Object.entries(shard.items)) {
      assert.equal(char.codePointAt(0)! % smallManifest.shardCount!, part.key, `${char} in the wrong shard`);
      seen.set(char, strokes);
    }
  }
  assert.deepEqual(seen, pack);
  // The shards share the manifest's version, so a changed shard changes every address.
  assert.equal(createHash('sha256').update(hashes.join('')).digest('hex'), smallManifest.version);
});
