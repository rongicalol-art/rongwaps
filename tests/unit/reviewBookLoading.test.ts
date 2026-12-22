import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test, type TestContext } from 'node:test';
import { loadReviewDeck, resolveReviewCards } from '../../src/services/activityDeckFetcher';
import { useAppStore } from '../../src/store/useAppStore';
import { pruneExcludedIds } from '../../src/utils/srs/deckExclusions';
import { distractorBooks } from '../../src/hooks/useDailyReview';
import { finishedDailyReview, reviewDay } from '../../src/utils/srs/reviewSession';

/**
 * The daily review loads only the vocabulary books its words are in, and a book that fails to load only affects
 * its own words: they are unknown (kept for later), never deleted. Runs the real pack loader over the real packs.
 */
const failing = new Set<number>();
const requested: string[] = [];
const bookOf = (path: string) => Number(/\/data\/vocabulary\/book-(\d+)\.json/.exec(path)?.[1] ?? 0);
const firstId = async (book: number) => (JSON.parse(await readFile(`public/data/vocabulary/book-${book}.json`, 'utf8')) as { items: { id: string }[] }).items[0].id;

let window: PropertyDescriptor | undefined;
before(() => {
  // A browser-like run (no disk shortcut), with the network replaced by the files in public/.
  window = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
});
after(() => {
  if (window) Object.defineProperty(globalThis, 'window', window); else Reflect.deleteProperty(globalThis, 'window');
});

function network(t: TestContext) {
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const path = String(input);
    requested.push(path);
    if (failing.has(bookOf(path))) return new Response('', { status: 503 });
    try {
      return new Response(new Uint8Array(await readFile(`public${path.replace(/\?.*$/, '')}`)), { headers: { 'Content-Type': 'application/json' } });
    } catch {
      return new Response('', { status: 404 });
    }
  });
}

function isolate(t: TestContext) {
  const original = useAppStore.getState();
  useAppStore.setState({ currentUser: null, localFlashcards: [], dailyReviewPlan: null, activeReviewSessionCards: null, srsData: {} });
  t.after(() => { failing.clear(); useAppStore.setState(original, true); });
  network(t);
}

test('a Book 1 review downloads Book 1 only', async (t) => {
  isolate(t);
  const id = await firstId(1);
  const { pool } = await resolveReviewCards([id]);
  assert.deepEqual(pool.map((card) => card.id), [id]);
  assert.deepEqual([...new Set(requested.map(bookOf).filter(Boolean))], [1]);
});

test('a book that fails to load leaves its words unknown, never deleted', async (t) => {
  isolate(t);
  const [book1, book2, book3] = await Promise.all([firstId(1), firstId(2), firstId(3)]);
  failing.add(2);
  const { pool, knownIds } = await resolveReviewCards([book1, book2, 'B1L01-removed']);
  assert.deepEqual(pool.map((card) => card.id), [book1], 'the loaded book still gives its cards');
  assert.equal(knownIds.has(book2), true, 'its book failed: unknown, so kept');
  assert.equal(knownIds.has('B1L01-removed'), false, 'its book loaded without it: deleted');
  assert.equal(knownIds.has(book3), true, 'its book was never needed: unknown, so kept');
  // A skipped word's exclusion survives; a deleted word's is dropped.
  assert.deepEqual(pruneExcludedIds([book2, book3, 'B1L01-removed'], knownIds), [book2, book3]);

  // The failure isn't remembered: once the book loads, its word is found.
  failing.clear();
  const again = await resolveReviewCards([book2]);
  assert.deepEqual(again.pool.map((card) => card.id), [book2]);
});

test('today\'s review keeps a word whose book failed and shows the rest', async (t) => {
  isolate(t);
  const [book1, book4] = await Promise.all([firstId(1), firstId(4)]);
  failing.add(4);
  useAppStore.setState({ dailyReviewPlan: { day: reviewDay(), cardIds: [book1, book4, 'B1L01-removed'], answers: {}, activeMs: 0, completed: false } });
  const { cards } = await loadReviewDeck({}, null);
  assert.deepEqual(cards.map((card) => card.id), [book1]);
  assert.deepEqual(useAppStore.getState().dailyReviewPlan?.cardIds, [book1, book4], 'only the deleted word leaves the plan');
});

test('a review missing a word whose book failed is not done when its session ends', async (t) => {
  isolate(t);
  const [book1, book4] = await Promise.all([firstId(1), firstId(4)]);
  failing.add(4);
  useAppStore.setState({ dailyReviewPlan: { day: reviewDay(), cardIds: [book1, book4], answers: {}, activeMs: 0, completed: false } });
  const { cards } = await loadReviewDeck({}, null);
  const answer = (id: string) => useAppStore.getState().markCardReviewed(id, 5, { id: `answer-${id}`, sessionId: 'review', source: 'daily', durationMs: 4_000, practiceOnly: false });
  cards.forEach((card) => answer(card.id));
  assert.equal(finishedDailyReview(useAppStore.getState().dailyReviewPlan), null, 'its session ended, but a planned word was never in it');

  // Once the book loads, its word is asked, and then the review is done.
  failing.clear();
  const again = await loadReviewDeck({}, null);
  assert.ok(again.cards.some((card) => card.id === book4));
  answer(book4);
  assert.equal(finishedDailyReview(useAppStore.getState().dailyReviewPlan)?.completed, true);
});

test('a review whose only books fail is an error to retry, not an empty or finished review', async (t) => {
  isolate(t);
  const book3 = await firstId(3);
  failing.add(3);
  const plan = { day: reviewDay(), cardIds: [book3], answers: { [book3]: 1 }, activeMs: 0, completed: false };
  useAppStore.setState({ dailyReviewPlan: plan });
  await assert.rejects(loadReviewDeck({}, null), /couldn’t load/);
  assert.deepEqual(useAppStore.getState().dailyReviewPlan, plan, 'today\'s review is not marked done');
});

test('a learner\'s own words still resolve when a course book fails', async (t) => {
  isolate(t);
  const [book1, book3] = await Promise.all([firstId(1), firstId(3)]);
  failing.add(3);
  const card = { id: 'mine', folderId: 'custom', traditional: '我的', simplified: '我的', pinyin: 'wǒ de', translation: 'mine', createdAt: 0, userId: 'local' };
  useAppStore.setState({ localFlashcards: [card] });
  const { pool, knownIds } = await resolveReviewCards([book1, 'custom-mine', 'custom-deleted', book3]);
  assert.deepEqual(pool.map((entry) => entry.id), [book1, 'custom-mine']);
  assert.equal(knownIds.has('custom-deleted'), false, 'looked up and not found: deleted');
  assert.equal(knownIds.has(book3), true, 'its book failed: unknown, so kept');
});

test('quiz options come from the asked words\' books, or for saved and own words from their matches or the current book', () => {
  const card = (id: string, bookId: number) => ({ id, bookId, lessonId: 1, front: '字', back: 'word' });
  assert.deepEqual(distractorBooks([card('B2L01-1-01', 2), card('star-字', 3)], 1), [2]);
  assert.deepEqual(distractorBooks([card('star-字', 3), card('custom-x', 0)], 1), [3]);
  assert.deepEqual(distractorBooks([card('custom-x', 0)], 4), [4]);
});
