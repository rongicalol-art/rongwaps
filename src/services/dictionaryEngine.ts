import { extractSearchVariants, sentenceMatchesForms } from '../../shared/wordForms';
import { createDictionaryIndex } from '../../shared/dictionaryIndex';
import { definitionStrings, sanitizeDictionaryDefinitions } from '../../shared/dictionaryDefinitions';
import { getDictionaryShard } from '../../shared/dictionaryShard';
import { parseMembers, type PartsIndex } from '../../shared/parts';
import { stripPinyinTones } from '../../shared/pinyinNormalize';
import { courseFields, firstPosTag, posTagsKey, rankExactRows, searchByCharacterComponents, searchEntryKey, searchInIndex, segmentChineseQuery, segmentPinyinQuery, type CompactSearchEntry, type SearchResult } from '../../shared/dictionarySearch';
import type { Flashcard } from '../data/flashcards';
import type { CourseExampleRecord, WordExample } from '../types/models';
import type { StudyPack, StudyPart } from '../utils/vocabulary/studyPack';
import type { DBDictionaryRow } from '../types/database';
import { dictionaryFolder, type HelpLanguage } from '../utils/helpText';

/**
 * The whole dictionary (search, exact rows, lesson cards, example sentences) over the content packs.
 * It runs on the learner's device in a worker (dictionary.worker.ts), so searching costs the host nothing
 * and keeps working offline once the packs are in the browser cache. Each part loads on first use:
 * tapping a word never waits for the search index. In another language than English the same files are
 * read from that language's folder, and a word that means nothing there is looked for in English.
 */
export type DictionaryLoader = <T>(path: string) => Promise<T>;
export interface DictionaryEngine {
  search(query: string, limit: number): Promise<SearchResult[]>;
  lookup(words: string[]): Promise<Record<string, DBDictionaryRow[]>>;
  course(words: string[]): Promise<Flashcard[]>;
  examples(word: string, limit: number): Promise<WordExample[]>;
}

type ShardManifest = { shards: Array<{ shard: number; path: string; sha256?: string }> };
type DictionaryShard = { schemaVersion: number; items: unknown[] };

/** A failed load is forgotten, so the next request tries again. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let value: Promise<T> | undefined;
  return () => {
    value ??= load().catch(error => { value = undefined; throw error; });
    return value;
  };
}

/** Two ranked lists as one, each keeping its own order. */
function mergeRanked(a: SearchResult[], b: SearchResult[]): SearchResult[] {
  const rows: SearchResult[] = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    rows.push(j >= b.length || (i < a.length && a[i].total_score >= b[j].total_score) ? a[i++] : b[j++]);
  }
  return rows;
}

export function createDictionaryEngine(json: DictionaryLoader, language: HelpLanguage = 'en'): DictionaryEngine {
  const isEnglish = language === 'en';
  const folder = dictionaryFolder(language);
  /** `shard.json?v=<hash>` is content-addressed: the browser keeps it without asking again. */
  const shardPaths = (directory: string) => once(async () => {
    const manifest = await json<ShardManifest>(`${directory}/manifest.json`);
    return new Map(manifest.shards.map(({ shard, path, sha256 }) => [shard, sha256 ? `${path}?v=${sha256.slice(0, 16)}` : path]));
  });
  const fallbackPath = (directory: string, shard: number) => `${directory}/shard-${String(shard).padStart(2, '0')}.json`;
  const dictionaryPaths = shardPaths(`${folder}/dictionary`);
  const posPaths = shardPaths('/data/dictionary-pos');

  const shards = new Map<number, Promise<DictionaryShard>>();
  /** Word types of rows the search index leaves out (it carries the others' itself); loaded shards stay cached. */
  const posShards = new Map<number, Promise<Record<string, string>>>();
  async function wordTypeOf(row: Pick<SearchResult, 'traditional' | 'pinyin_accented'>): Promise<string | undefined> {
    const shard = getDictionaryShard(row.traditional);
    let pack = posShards.get(shard);
    if (!pack) {
      pack = posPaths().then(paths => json<{ items: Record<string, string> }>(paths.get(shard) ?? fallbackPath('/data/dictionary-pos', shard)))
        .then(data => data.items).catch(() => ({}));
      posShards.set(shard, pack);
    }
    return firstPosTag((await pack)[posTagsKey(row.traditional, row.pinyin_accented)]);
  }

  /** Dictionary row → its Taiwan reading, for the rows CC-CEDICT spells the mainland way. Without the file those are shown. */
  const taiwanFile = once(async () => new Map(Object.entries((await json<{ readings: Record<string, string> }>('/data/pronunciation/taiwan-words.json')).readings)));
  const taiwanWords = () => taiwanFile().catch(() => new Map<string, string>());

  async function lookup(words: string[]) {
    const result: Record<string, DBDictionaryRow[]> = {};
    const byShard = new Map<number, Set<string>>();
    for (const word of words) {
      result[word] = [];
      const key = getDictionaryShard(word);
      const group = byShard.get(key) ?? new Set<string>();
      group.add(word);
      byShard.set(key, group);
    }
    await Promise.all([...byShard].map(async ([key, group]) => {
      let promise = shards.get(key);
      if (!promise) {
        const loading = dictionaryPaths().then(paths => json<DictionaryShard>(paths.get(key) ?? fallbackPath(`${folder}/dictionary`, key)));
        loading.catch(() => { if (shards.get(key) === loading) shards.delete(key); });
        promise = loading;
        shards.set(key, promise);
        if (shards.size > 12) shards.delete(shards.keys().next().value!);
      }
      const [pack, taiwan] = await Promise.all([promise, taiwanWords()]);
      if (pack.schemaVersion === 2) {
        for (const [id, simplified, rawTraditional, pinyin_accented, english, translated] of pack.items as [number, string, string, string, string[], (string | null)[]?][]) {
          const traditional = rawTraditional || simplified;
          const matchTrad = group.has(traditional);
          const matchSimp = simplified !== traditional && group.has(simplified);
          if (!matchTrad && !matchSimp) continue;
          const taiwan_pinyin = taiwan.get(String(id));
          const row: DBDictionaryRow = { id, simplified, traditional, pinyin_accented, ...(taiwan_pinyin ? { taiwan_pinyin } : {}), pinyin_flat: null,
            definitions: translated ? english.map((sense, place) => translated[place] ?? sense) : english, ...(translated ? { english } : {}) };
          if (matchTrad) result[traditional].push(row);
          if (matchSimp) result[simplified].push(row);
        }
      } else {
        for (const row of pack.items as DBDictionaryRow[]) {
          if (group.has(row.traditional)) result[row.traditional].push(row);
          if (row.simplified !== row.traditional && group.has(row.simplified)) result[row.simplified].push(row);
        }
      }
    }));
    return result;
  }

  const courseData = once(async () => {
    const pack = await json<{ cards: Flashcard[]; entries: [string, number][]; rows: [number, number][] }>(`${folder}/search/course-lookup.json`);
    const byKey = new Map(pack.entries.map(([key, id]) => [key, pack.cards[id]]));
    // The lesson card of each dictionary row's own reading (built with the wordEntry rules).
    const byRow = new Map(pack.rows.map(([rowId, id]) => [rowId, pack.cards[id]]));
    const byWord = new Map<string, Flashcard[]>();
    for (const [key, card] of byKey) {
      const word = key.split('\u0000')[0];
      const list = byWord.get(word) ?? [];
      list.push(card);
      byWord.set(word, list);
    }
    return { cards: pack.cards, byKey, byRow, byWord };
  });

  async function course(words: string[]) {
    const { byWord } = await courseData();
    const selected = new Map<string, Flashcard>();
    for (const word of words) for (const card of byWord.get(word) ?? []) selected.set(`${card.id}:${card.pinyin}`, card);
    return [...selected.values()];
  }

  const studyParts = once(async () => (await json<{ parts: StudyPart[] }>('/data/study/manifest.json')).parts);
  const studyCache = new Map<string, { pack: StudyPack; extrasByCardId: Map<string, StudyPack['extras'][number]> }>();
  const corpus = once(async () => {
    const manifest = await json<{ books: Array<{ path: string }> }>('/data/course-examples/manifest.json');
    return (await Promise.all(manifest.books.map(book => json<{ records: CourseExampleRecord[] }>(book.path)))).flatMap(pack => pack.records);
  });

  async function examples(word: string, limit: number): Promise<WordExample[]> {
    const { cards, byKey } = await courseData();
    const card = byKey.get(word);
    if (card) {
      const part = (await studyParts()).find(part => part.ids.includes(card.id));
      if (part) {
        let cached = studyCache.get(part.path);
        if (!cached) {
          const pack = await json<StudyPack>(part.path);
          const extrasByCardId = new Map<string, StudyPack['extras'][number]>();
          for (const row of pack.extras) {
            const cardId = (JSON.parse(row.key) as [string])[0];
            if (cardId && !extrasByCardId.has(cardId)) extrasByCardId.set(cardId, row);
          }
          cached = { pack, extrasByCardId };
          studyCache.set(part.path, cached);
        }
        if (studyCache.size > 4) studyCache.delete(studyCache.keys().next().value!);
        const extras = cached.extrasByCardId.get(card.id);
        const sentences = extras?.examples.map(([id]) => cached!.pack.sentences[id]).filter(example => example.chinese.includes(word)) ?? [];
        // Study packs hold same-lesson examples only; a short list tops up from the full corpus below.
        if (sentences.length >= limit) return [...sentences.filter(sentence => sentence.audio), ...sentences.filter(sentence => !sentence.audio)].slice(0, limit);
      }
    }
    const records = await corpus();
    const forms = extractSearchVariants(word);
    const sentences: WordExample[] = records.filter(record => sentenceMatchesForms(record.traditional, forms, card?.pos)
      || sentenceMatchesForms(record.simplified, forms, card?.pos)).map(record => ({
        chinese: record.traditional, pinyin: record.pinyin, english: record.english, audio: record.audio,
        sourceCardId: record.sourceCardId, sourceFront: record.sourceFront, sourceBookId: record.bookId, sourceLessonId: record.lessonId,
      }));
    for (const source of cards) for (const example of source.examples ?? []) {
      if (sentenceMatchesForms(example.chinese, forms, card?.pos)) sentences.push({ ...example,
        sourceCardId: source.id, sourceFront: source.front, sourceBookId: source.bookId, sourceLessonId: source.lessonId,
      });
    }
    const seen = new Set<string>();
    return [...sentences.filter(sentence => sentence.audio), ...sentences.filter(sentence => !sentence.audio)]
      .filter(sentence => {
        if (!sentence.chinese.includes(word) || !sentence.pinyin || !sentence.english || seen.has(sentence.chinese)) return false;
        seen.add(sentence.chinese); return true;
      }).slice(0, limit);
  }

  const searchData = once(async () => {
    const [{ items }, pack] = await Promise.all([
      json<{ items: CompactSearchEntry[] }>(`${folder}/search/dictionary-search-index.json`),
      json<{ parents: Record<string, string>; phonetic: Record<string, string> }>('/data/relations/parts.json'),
    ]);
    const parts: PartsIndex = { parents: new Map(Object.entries(pack.parents).map(([key, value]) => [key, parseMembers(value)])), phonetic: new Map(Object.entries(pack.phonetic)) };
    return { items, parts, index: createDictionaryIndex(items, isEnglish ? 'english' : 'other'), byId: new Map(items.map(item => [item[0], item])) };
  });
  /** The most common words in English: enough to answer an English word, and a fifth of the whole index. */
  const commonEnglish = once(async () => createDictionaryIndex((await json<{ items: CompactSearchEntry[] }>('/data/search/common-words.json')).items));

  /**
   * In another language: plain letters that are no whole meaning there may be English ("water", "sun"), so the common
   * words are searched in English too, and shown with their meanings in the learner's language. A spelling mistake is
   * only looked for when neither has the word.
   */
  async function searchBoth(query: string, limit: number): Promise<SearchResult[]> {
    const { index, byId } = await searchData();
    const own = index.search(query, limit, false);
    const typed = query.trim().toLowerCase().normalize('NFC');
    const isMeaning = own.some(row => definitionStrings(row.definitions).some(text => text.toLowerCase().split(/[;,]/).some(part => part.trim() === typed)));
    if (isMeaning || /\p{Script=Han}/u.test(query)) return own;
    const english = /^[ -~]+$/.test(typed) ? await commonEnglish().catch(() => null) : null;
    const found = mergeRanked(own, english?.search(query, limit, false) ?? []);
    return (found.length ? found : mergeRanked(index.search(query, limit), english?.search(query, limit) ?? []))
      .map(row => ({ ...row, ...sanitizeDictionaryDefinitions(byId.get(row.id)?.[5] ?? []) }));
  }
  /** The words Taiwan also spells otherwise (垃圾 lā jī, lèsè), under the Taiwan spelling and without their meanings. */
  const taiwanSpelled = once(async () => {
    const [{ items }, readings] = await Promise.all([searchData(), taiwanFile()]);
    return items.flatMap(([id, simplified, traditional, , flat, , frequency]): CompactSearchEntry[] => {
      const reading = readings.get(String(id));
      const taiwanFlat = reading ? stripPinyinTones(reading).replace(/[^a-z]/g, '') : flat;
      return reading && taiwanFlat !== flat ? [[id, simplified, traditional, reading, taiwanFlat, [], frequency]] : [];
    });
  });
  /** A learner types the reading the app shows them, so it finds the word too; the row found is the dictionary's own. */
  async function searchTaiwanSpelling(query: string, limit: number): Promise<SearchResult[]> {
    if (/[\p{Script=Han}*?＊？]/u.test(query)) return [];
    const { byId } = await searchData();
    return searchInIndex(await taiwanSpelled().catch(() => []), query, limit, false, 'other').map(row => {
      const [, , , pinyin_accented, , definitions] = byId.get(row.id)!;
      return { ...row, pinyin_accented, ...sanitizeDictionaryDefinitions(definitions) };
    });
  }
  const cache = new Map<string, SearchResult[]>();

  async function search(query: string, limit: number): Promise<SearchResult[]> {
    const key = `${query}:${limit}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const [{ items, parts, index, byId }, { byRow }] = await Promise.all([searchData(), courseData()]);
    let results = searchByCharacterComponents(items, parts, query, limit);
    if (!results.length) results = mergeRanked(isEnglish ? index.search(query, limit) : await searchBoth(query, limit), await searchTaiwanSpelling(query, limit));
    if (!results.length) results = /\p{Script=Han}/u.test(query) ? segmentChineseQuery(items, query, limit) : segmentPinyinQuery(items, query, limit);
    // The compact search corpus excludes rare stubs; exact dictionary entries still lead.
    const exactRows = !/[\s+＋*?＊？a-z]/i.test(query) && /\p{Script=Han}/u.test(query) ? rankExactRows((await lookup([query]))[query], query, row => byId.get(row.id)?.[6]) : [];
    const exact = exactRows.map((row): SearchResult => ({
      id: row.id, simplified: row.simplified, traditional: row.traditional, pinyin_accented: row.pinyin_accented ?? '',
      ...sanitizeDictionaryDefinitions(row.definitions), match_type: 'exact', total_score: 6200 + (byId.get(row.id)?.[6] ?? 0),
    }));
    // One row per word and reading.
    const seen = new Set<string>();
    results = [...exact, ...results].filter(row => {
      const entry = searchEntryKey(row.traditional, row.pinyin_accented);
      if (seen.has(entry)) return false;
      seen.add(entry);
      return true;
    }).slice(0, limit);
    // A rare word whose meanings nobody translated yet has none in this language's index: the shard still has its English.
    const bare = isEnglish ? [] : results.filter(row => !row.definitions.length);
    if (bare.length) {
      const rows = new Map(Object.values(await lookup([...new Set(bare.map(row => row.traditional))])).flat().map(row => [row.id, row]));
      results = results.map(row => (row.definitions.length ? row : { ...row, ...sanitizeDictionaryDefinitions(rows.get(row.id)?.definitions) }));
    }
    // The lesson's meaning, reading and tag; else the Taiwan reading and the word type of the dictionary's first sense.
    const taiwan = await taiwanWords();
    results = await Promise.all(results.map(async row => {
      const card = byRow.get(row.id);
      if (card) return { ...row, ...courseFields(row, card) };
      const pos = byId.has(row.id) ? byId.get(row.id)![7] : await wordTypeOf(row);
      const coursePinyin = taiwan.get(String(row.id));
      return { ...row, ...(coursePinyin ? { coursePinyin } : {}), ...(pos ? { pos } : {}) };
    }));
    cache.set(key, results);
    if (cache.size > 96) cache.delete(cache.keys().next().value!);
    return results;
  }

  return { search, lookup, course, examples };
}
