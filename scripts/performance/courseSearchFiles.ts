import { courseFields, type CompactSearchEntry } from '../../shared/dictionarySearch';
import type { Flashcard } from '../../src/data/flashcards';

/** The course cards the dictionary shows, by each written form (`entries`) and by the dictionary row whose reading they teach (`rows`): places in `cards`. */
export interface CourseLookup {
  cards: Flashcard[];
  entries: Array<[key: string, card: number]>;
  rows: Array<[row: number, card: number]>;
}

// Phones search the most common words themselves (~0.65 MB Brotli); the whole index answers after them.
const COMMON_WORD_COUNT = 20_000;

/** What a search reads beside its index, in the index's language: the course cards, and the most common words with their lesson and Taiwan reading. */
export function courseSearchFiles(folder: string, lookup: CourseLookup, index: readonly CompactSearchEntry[], taiwan: Record<string, string>): Array<[path: string, bytes: Buffer]> {
  const cardByRow = new Map(lookup.rows.map(([row, card]) => [row, lookup.cards[card]]));
  // The search index is sorted most common first; course tags match the full search's (same links, same rule).
  // Without the rows' word types: the full dictionary's answer brings them, and the slice stays under its budget.
  const items = index.slice(0, COMMON_WORD_COUNT).map(item => item.slice(0, 7) as CompactSearchEntry);
  const course = items.flatMap(([id, , , pinyin_accented]) => {
    const card = cardByRow.get(id);
    if (!card) return taiwan[id] ? [[id, { coursePinyin: taiwan[id] }]] : [];
    // Phone rows show no speaker; the simple gloss and recordings arrive with the full answer.
    const fields = courseFields({ pinyin_accented }, card);
    delete fields.courseSimple;
    delete fields.audio;
    return [[id, fields]];
  });
  return [
    [`${folder}/search/course-lookup.json`, Buffer.from(JSON.stringify(lookup))],
    [`${folder}/search/common-words.json`, Buffer.from(JSON.stringify({ schemaVersion: 1, items, course }))],
  ];
}
