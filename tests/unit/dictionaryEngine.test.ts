import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { CourseLookup } from '../../scripts/performance/courseSearchFiles';
import { buildDictionaryHelp } from '../../scripts/performance/dictionaryHelp';
import { buildStudyPacks } from '../../scripts/performance/studyPacks';
import { createDictionaryEngine } from '../../src/services/dictionaryEngine';
import type { HelpLanguage } from '../../src/utils/helpText';
import { buildWordEntry, readingHeadline, searchRowMeaning, senseText } from '../../src/utils/vocabulary/wordEntry';

/** What the build makes, as the site serves it beside the committed packs. */
const packs = await buildStudyPacks(process.cwd());

function openDictionary(language: HelpLanguage = 'en') {
  const loaded: string[] = [];
  const engine = createDictionaryEngine(async <T>(path: string) => {
    loaded.push(path);
    const file = path.replace(/\?.*$/, '');
    return JSON.parse(packs.get(file)?.toString() ?? await readFile(resolve('public', `.${file}`), 'utf8')) as T;
  }, language);
  return { engine, loaded };
}

test('the on-device dictionary answers from the content packs, loading each part only when first needed', async () => {
  const { engine, loaded } = openDictionary();

  // Tapping a word reads one small shard, by its content-addressed name, and the Taiwan readings; never the search index.
  const rows = await engine.lookup(['你好']);
  assert.ok(JSON.stringify(rows).includes('你好'));
  assert.deepEqual(loaded.map(path => path.replace(/shard-\d+\.json\?v=[a-f0-9]{16}$/, 'shard')), ['/data/dictionary/manifest.json', '/data/pronunciation/taiwan-words.json', '/data/dictionary/shard']);
  assert.ok(JSON.stringify(await engine.course(['你好'])).includes('你好'));
  assert.ok((await engine.examples('同學', 3)).length);
  assert.ok(!loaded.includes('/data/search/dictionary-search-index.json'));

  const started = performance.now();
  const results = await engine.search('teacher', 30);
  const coldMs = performance.now() - started;
  assert.ok(results.some(row => row.simplified === '老师'));
  assert.ok(Buffer.byteLength(JSON.stringify(results)) < 30_000);
  const warm = performance.now();
  assert.equal(await engine.search('teacher', 30), results, 'a repeated search is answered from memory');
  assert.ok((await engine.search('老師', 5)).some(row => row.traditional === '老師' && row.match_type === 'exact'));
  const warmMs = performance.now() - warm;
  assert.equal(loaded.filter(path => path === '/data/search/dictionary-search-index.json').length, 1);
  assert.ok(!loaded.some(path => path.startsWith('/data/help/')), 'English reads no other language');

  const batches = Array.from({ length: 15 }, (_, i) => Array.from({ length: 30 }, (_, j) => String.fromCodePoint(0x4e00 + i * 30 + j)));
  assert.equal((await Promise.all(batches.map(batch => engine.lookup(batch)))).length, 15);
  console.log(JSON.stringify({ coldDictionaryMs: Math.round(coldMs), warmDictionaryMs: Math.round(warmMs) }));
});

test('a word Taiwan spells otherwise is found by either spelling, as the same row', async () => {
  const { engine } = openDictionary();
  for (const query of ['lese', 'lèsè', 'laji']) {
    const row = (await engine.search(query, 30)).find(({ traditional }) => traditional === '垃圾');
    assert.deepEqual([row?.pinyin_accented, row?.coursePinyin, row?.definitions[0]], ['lā jī', 'lèsè', 'trash'], query);
  }
  assert.equal((await engine.search('lese', 30))[0].traditional, '垃圾');
  assert.equal((await engine.search('laji', 30)).filter(({ traditional }) => traditional === '垃圾').length, 1);
});

test('a pack that fails to load is asked for again on the next request', async () => {
  let fail = true;
  const engine = createDictionaryEngine(async <T>(path: string) => {
    if (fail) throw new Error('offline');
    if (path.endsWith('manifest.json')) return { shards: [] } as T;
    return { schemaVersion: 2, items: [[7, '好', '', 'hǎo', ['good']]] } as T;
  });
  await assert.rejects(engine.lookup(['好']), /offline/);
  fail = false;
  assert.equal((await engine.lookup(['好']))['好'][0].id, 7);
});

for (const language of ['id', 'vi'] as const) {
  const files = await buildDictionaryHelp(process.cwd(), language, JSON.parse(packs.get('/data/search/course-lookup.json')!.toString()) as CourseLookup);
  for (const [path, bytes] of files) packs.set(path, bytes);
}

/** The first rows' words, and what the list says they mean. */
const found = async (engine: ReturnType<typeof openDictionary>['engine'], query: string, count = 5) => (await engine.search(query, 30)).slice(0, count).map(row => ({ word: row.traditional, meaning: searchRowMeaning(row) }));

test('a learner searches the dictionary in Indonesian, in English, by pinyin or by characters', async () => {
  const { engine, loaded } = openDictionary('id');
  assert.deepEqual((await found(engine, 'rumah sakit', 1))[0], { word: '醫院', meaning: 'rumah sakit' });
  // 用 also means "(sopan) makan; minum": a labelled sense comes after the words that simply mean it.
  assert.deepEqual((await found(engine, 'makan', 1))[0], { word: '吃', meaning: 'makan' });
  assert.deepEqual((await found(engine, 'minum', 1))[0], { word: '喝', meaning: 'minum' });
  assert.ok(!loaded.includes('/data/search/common-words.json'), 'an Indonesian word needs no English');
  // Typed in English, shown in Indonesian.
  assert.deepEqual((await found(engine, 'water', 1))[0], { word: '水', meaning: 'air' });
  assert.ok((await found(engine, 'xuexi', 1))[0].meaning.includes('belajar'));
  assert.deepEqual((await found(engine, '老師', 1))[0], { word: '老師', meaning: 'guru' });
  assert.ok(loaded.every(path => !path.startsWith('/data/dictionary/') && path !== '/data/search/dictionary-search-index.json'), 'the English index and shards are never downloaded');
});

test('Vietnamese is found with or without its marks, and marks that were typed count', async () => {
  const { engine, loaded } = openDictionary('vi');
  const friend = { word: '朋友', meaning: 'bạn bè' };
  for (const query of ['bạn bè', 'BẠN BÈ']) assert.deepEqual((await found(engine, query, 1))[0], friend);
  assert.deepEqual((await found(engine, 'ăn', 1))[0], { word: '吃', meaning: 'ăn' });
  await engine.search('nướ', 5);
  assert.ok(!loaded.includes('/data/search/common-words.json'), 'a word with marks is never English');
  assert.deepEqual((await found(engine, 'ban be', 1))[0], friend);
  const table = await found(engine, 'bàn', 12);
  assert.ok(table.some(({ word }) => word === '桌子'));
  assert.ok(!table.some(({ word }) => word === '朋友'), 'bàn is not bạn');
  assert.ok(table.some(({ word }) => word === '半'), 'it may also be pinyin');
  assert.deepEqual((await found(engine, 'nước', 2)).map(({ word }) => word).sort(), ['國', '水'], 'nước is both water and country');
  assert.ok((await found(engine, 'sun')).some(({ word }) => word === '太陽'), 'plain letters may be English');
});

test('a word page reads the English senses for its rules and shows the learner’s', async () => {
  const { engine } = openDictionary('vi');
  const word = '時代';
  const row = (await engine.lookup([word]))[word][0];
  assert.equal((row.definitions as string[]).length, row.english!.length);
  const entry = buildWordEntry(word, [row], await engine.course([word]))!;
  const senses = entry.readings[0].groups.flatMap(group => group.senses);
  assert.equal(readingHeadline(entry.readings[0]), 'thời đại');
  assert.ok(senses.every(sense => /^[\x20-\x7e]+$/.test(sense.text)), 'a sense is named by its English');
  assert.equal(new Set(senses.map(sense => senseText(sense))).size, senses.length, '"age" and "era" are both thời đại: listed once');
  assert.deepEqual(entry.readings[0].measureWords.map(({ char }) => char), ['個']);
});
