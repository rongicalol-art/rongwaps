import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { buildDictionaryHelp, readDictionaryHelp } from '../../scripts/performance/dictionaryHelp';
import type { CompactSearchEntry } from '../../shared/dictionarySearch';
import type { SenseExampleRow } from '../../src/utils/packValidators';
import { readJson } from '../acceptance_helpers';

/** content/help/<language>/*.tsv: the dictionary in Indonesian and Vietnamese, from two free dictionaries and our own translations. */
type Row = [id: number, simplified: string, traditional: string, pinyin: string, senses: string[]];
const rows = new Map(readdirSync('public/data/dictionary').filter((name) => name.startsWith('shard-'))
  .flatMap((name) => readJson<{ items: Row[] }>(`public/data/dictionary/${name}`).items.map((row) => [row[0], row] as const)));
const table = (language: string, name: string) => readFileSync(`content/help/${language}/${name}`, 'utf8').split('\n').filter(Boolean).map((line) => line.split('\t'));
/** The Chinese inside a sense, with its reading: 和|和[he2]. */
const chinese = (text: string) => (text.match(/\p{Script=Han}+(?:\|\p{Script=Han}+)?(?:\[[^\]]*\])?/gu) ?? []).sort().join(' ');

for (const language of ['id', 'vi'] as const) {
  test(`${language}: every line belongs to the dictionary row it names`, () => {
    // After the dictionary changes, a line that no longer fits is not used; run alignDictionaryHelp.py again.
    const stale = table(language, 'dictionary.tsv').filter(([id, word, ...texts]) => {
      const row = rows.get(Number(id));
      return !row || (row[2] || row[1]) !== word || row[4].length !== texts.length;
    });
    assert.deepEqual(stale.slice(0, 5), []);
    const own = table(language, 'dictionary-own.tsv').filter(([id, place, , english]) => rows.get(Number(id))?.[4][Number(place)]?.trim() !== english);
    assert.deepEqual(own.slice(0, 5), []);
  });

  test(`${language}: our own translations keep the Chinese of the sense, and say something`, () => {
    assert.deepEqual(table(language, 'dictionary-own.tsv').filter(([, , , english, text]) => !text?.trim() || chinese(english) !== chinese(text)).slice(0, 5), []);
    assert.deepEqual(table(language, 'characters-own.tsv').map(([character, english]) => [character, english]), table(language === 'id' ? 'vi' : 'id', 'characters-own.tsv').map(([character, english]) => [character, english]));
  });

  test(`${language}: every word a search can find, and every example, is translated`, async () => {
    const help = await readDictionaryHelp(process.cwd(), language);
    const index = readJson<{ items: CompactSearchEntry[] }>('public/data/search/dictionary-search-index.json').items;
    const bare = index.filter(([id]) => !help.senses(rows.get(id)!)?.some(Boolean)).map(([id, word]) => `${id} ${word}`);
    assert.deepEqual(bare.slice(0, 10), []);
    const examples = readdirSync('public/data/dictionary-examples').filter((name) => name.startsWith('shard-'))
      .flatMap((name) => Object.values(readJson<{ items: Record<string, SenseExampleRow[]> }>(`public/data/dictionary-examples/${name}`).items).flat());
    assert.deepEqual(examples.filter(([, , , english]) => !help.text(english)).map(([, , , english]) => english), []);
  });
}

test('the built files keep the shape of the English ones', async () => {
  const files = await buildDictionaryHelp(process.cwd(), 'id', { cards: [], entries: [], rows: [] });
  const manifest = JSON.parse(files.get('/data/help/id/dictionary/manifest.json')!.toString()) as { shards: Array<{ path: string; count: number; bytes: number }> };
  assert.equal(manifest.shards.length, readJson<{ shards: unknown[] }>('public/data/dictionary/manifest.json').shards.length);
  for (const { path, count, bytes } of manifest.shards.slice(0, 4)) {
    const shard = JSON.parse(files.get(path)!.toString()) as { items: Array<[...Row, (string | null)[]?]> };
    assert.equal(files.get(path)!.length, bytes);
    assert.equal(shard.items.length, count);
    assert.ok(shard.items.every(([, , , , english, senses]) => !senses || senses.length === english.length));
    // "to faint" and "to pass out" are one word in Indonesian: a row says it once.
    assert.ok(shard.items.every(([, , , , , senses]) => { const said = (senses ?? []).filter(Boolean); return new Set(said).size === said.length; }));
  }
  // A vulgar word is known by its English, so its row says so; it can be looked up, but is never suggested.
  const { items } = JSON.parse(files.get('/data/help/id/search/dictionary-search-index.json')!.toString()) as { items: CompactSearchEntry[] };
  const noisy = new Set(items.filter((item) => item[8]).map((item) => item[2] || item[1]));
  assert.ok(noisy.has('狗娘養的') && noisy.has('賤貨') && !noisy.has('老師'));
});
