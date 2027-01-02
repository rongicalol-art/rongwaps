import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { createDictionaryEngine } from '../../src/services/dictionaryEngine';
import { alignWordSyllables } from '../../src/utils/pinyin/pinyinTones';
import { toZhuyin } from '../../src/utils/pinyin/zhuyin';
import { readJson } from '../acceptance_helpers';

/** public/data/pronunciation/taiwan-words.json: the Taiwan reading of the rows CC-CEDICT spells the mainland way. */
const pack = readJson<{ count: number; readings: Record<string, string> }>('public/data/pronunciation/taiwan-words.json');
const rows = new Map(readdirSync('public/data/dictionary').filter((name) => name.startsWith('shard-'))
  .flatMap((name) => readJson<{ items: [number, string, string, string][] }>(`public/data/dictionary/${name}`).items)
  .map(([id, simplified, traditional, pinyin]) => [String(id), { word: traditional || simplified, pinyin }]));
const readingOf = (word: string) => [...rows].filter(([, row]) => row.word === word).map(([id]) => pack.readings[id] ?? null);

test('every Taiwan reading belongs to a dictionary row, changes it, and gives each character one syllable', () => {
  const ids = Object.keys(pack.readings);
  assert.equal(ids.length, pack.count);
  assert.ok(ids.length > 3000);
  const wrong = ids.filter((id) => {
    const row = rows.get(id);
    const syllables = row && alignWordSyllables(row.word, pack.readings[id]);
    return !row || row.pinyin === pack.readings[id] || !syllables?.every((syllable) => !syllable || toZhuyin(syllable.text));
  });
  assert.deepEqual(wrong, []);
});

test('only what the Ministry of Education confirms changes', () => {
  assert.deepEqual(readingOf('研究'), ['yán jiù']);
  assert.deepEqual(readingOf('研究人員'), ['yán jiù rén yuán']);
  assert.deepEqual(readingOf('垃圾'), ['lè sè']);
  assert.deepEqual(readingOf('微軟'), ['Wéi ruǎn'], 'a name keeps its capital letter');
  // Both regions read these the same, or the Ministry gives the mainland reading too.
  for (const word of ['人質', '亞洲', '澎湖', '差點', '炸雞', '應聘者']) assert.ok(readingOf(word).every((reading) => reading === null), word);
});

test('search and the word page show the Taiwan reading, and typing either one finds the word', async () => {
  const lookup = { schemaVersion: 1, cards: [], entries: [], rows: [] };
  const engine = createDictionaryEngine(async <T>(path: string) => (path.endsWith('course-lookup.json') ? lookup : readJson(`public${path.split('?')[0]}`)) as T);
  for (const query of ['研究', 'yánjiū', 'yanjiu']) {
    const row = (await engine.search(query, 20)).find((result) => result.traditional === '研究');
    assert.equal(row?.coursePinyin, 'yán jiù', query);
  }
  assert.equal((await engine.search('laji', 20)).find((result) => result.traditional === '垃圾')?.coursePinyin, 'lè sè');
  assert.equal((await engine.lookup(['研究']))['研究'][0].taiwan_pinyin, 'yán jiù');
});
