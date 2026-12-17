import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, mock, test } from 'node:test';
import { buildStudyPacks } from '../../scripts/performance/studyPacks';
import { resolveReviewCards } from '../../src/services/activityDeckFetcher';
import { getCourseVocabForBooksOf } from '../../src/services/courseVocabLookup';
import { useAppStore } from '../../src/store/useAppStore';
import type { Flashcard } from '../../src/data/flashcards';
import { buildCourseVocabLookupMap, buildCourseWordBooks, courseWordBookIds } from '../../src/utils/vocabulary/courseLookup';
import { prepareVocabulary } from '../../src/utils/vocabulary/vocabularyMapping';

/**
 * Saved words, own cards and word-building tiles look up course words from only the books those words are in
 * (the build's word → books index), instead of downloading all four books.
 */
const allCards = async () => prepareVocabulary((await Promise.all([1, 2, 3, 4].map(async (book) =>
  (JSON.parse(await readFile(`public/data/vocabulary/book-${book}.json`, 'utf8')) as { items: unknown[] }).items))).flat() as never);

const requested: string[] = [];
/** Every request's start and end, with `delayMs` per response, to see which downloads overlap. */
const events: string[] = [];
let delayMs = 0;
let window: PropertyDescriptor | undefined;
before(async () => {
  const assets = await buildStudyPacks(process.cwd());
  window = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
  mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const path = String(input).replace(/\?.*$/, '');
    requested.push(path);
    events.push(`start ${path}`);
    const bytes = assets.get(path) ?? await readFile(`public${path}`).catch(() => null);
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    events.push(`end ${path}`);
    return bytes ? new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'application/json' } }) : new Response('', { status: 404 });
  });
});
after(() => {
  mock.restoreAll();
  if (window) Object.defineProperty(globalThis, 'window', window); else Reflect.deleteProperty(globalThis, 'window');
});

test('the books a word is in give the same lookup answers as all four books, for every course word and reading', async () => {
  const cards: Flashcard[] = await allCards();
  const full = buildCourseVocabLookupMap(cards);
  const index = new Map(Object.entries(buildCourseWordBooks(cards)));
  const partial = new Map<string, Map<string, Flashcard>>();
  let checked = 0;
  for (const [key, card] of full) {
    const word = key.split('\u0000')[0];
    const books = courseWordBookIds(index, [word]);
    assert.ok(books.length, `${word} has a book`);
    const map = partial.get(books.join(',')) ?? buildCourseVocabLookupMap(cards.filter((entry) => books.includes(entry.bookId)));
    partial.set(books.join(','), map);
    assert.equal(map.get(key)?.id, card.id, key);
    checked += 1;
  }
  assert.ok(checked > 8000);
});

test('a review with a saved Book 1 word downloads Book 1 only and still finds its course recording', async () => {
  const cards: Flashcard[] = await allCards();
  const index = buildCourseWordBooks(cards);
  assert.equal(index['老師'], 1, '老師 is a Book 1 word only');
  useAppStore.setState({ currentUser: null, localFlashcards: [] });
  const { pool } = await resolveReviewCards(['star-老師']);
  assert.deepEqual(pool.map((card) => card.id), ['star-老師']);
  assert.ok(pool[0].audio, 'the course recording is found');
  assert.equal(pool[0].bookId, 1);
  assert.deepEqual([...new Set(requested.filter((path) => path.startsWith('/data/vocabulary/book-')))], ['/data/vocabulary/book-1.json']);
});

test('word-building tiles load only the books those characters are words in', async () => {
  requested.length = 0;
  const map = await getCourseVocabForBooksOf(['你', '好']);
  assert.ok(map.get('你') && map.get('好'));
  const books = courseWordBookIds(new Map(Object.entries(buildCourseWordBooks(await allCards()))), ['你', '好']);
  assert.ok(books.length < 4);
  for (const path of requested.filter((entry) => entry.startsWith('/data/vocabulary/book-'))) {
    assert.ok(books.some((book) => path === `/data/vocabulary/book-${book}.json`), `${path} holds neither character`);
  }
});

test('a review with course and saved words downloads the saved word\'s book alongside the course book, not after', async (t) => {
  // Runs last: Books 3 and 4 aren't loaded yet. 業務 is a Book 4 word only.
  assert.equal(buildCourseWordBooks(await allCards())['業務'], 1 << 3, 'Book 4 only');
  useAppStore.setState({ currentUser: null, localFlashcards: [] });
  events.length = 0;
  delayMs = 30;
  t.after(() => { delayMs = 0; });
  const { pool } = await resolveReviewCards(['B3L01-1-01', 'star-業務']);
  assert.deepEqual(pool.map((card) => card.id), ['B3L01-1-01', 'star-業務']);
  assert.equal(pool[1].bookId, 4, 'the saved word still finds its course card');
  const book3Done = events.indexOf('end /data/vocabulary/book-3.json');
  assert.ok(book3Done >= 0);
  assert.ok(events.indexOf('start /data/vocabulary/book-4.json') < book3Done, events.join('\n'));
  const dictionary = events.findIndex((event) => event.startsWith('start /data/dictionary/'));
  if (dictionary >= 0) assert.ok(dictionary < book3Done, events.join('\n'));
});
