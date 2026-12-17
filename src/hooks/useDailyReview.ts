import { useEffect, useMemo, useRef, useState } from 'react';
import type { Flashcard } from '../data/flashcards';
import { resolveReviewCards } from '../services/activityDeckFetcher';
import { fetchVocabularyBooks, vocabularyPackBook } from '../services/contentPacks';
import { prepareVocabulary } from '../services/vocabularyService';
import { useAppStore } from '../store/useAppStore';
import { SHARED_REVIEW_SESSION_KEY } from '../utils/lesson/lessonPartSelection';
import { clearQuizSnapshot, getQuizResume } from '../utils/srs/resumeState';
import { EXTRA_REVIEW_WORDS, extraReviewIds, finishedDailyReview, isExtraDailyReview } from '../utils/srs/reviewSession';
import { dropCachedActivityDeck } from './useActivityDataLoader';

/**
 * Sets up an extra round ("Review 10 more"): the words still due, without the place or deck the round before left.
 * False when none are left (another device may have reviewed them meanwhile).
 */
export function prepareExtraReview(): boolean {
  const store = useAppStore.getState();
  const ids = extraReviewIds(store.srsData, store.dailyReviewPlan);
  if (ids.length === 0) return false;
  for (const key of getQuizResume(SHARED_REVIEW_SESSION_KEY, store)?.keys ?? []) {
    store.clearSessionProgressIndex(key);
    clearQuizSnapshot(key);
  }
  dropCachedActivityDeck(SHARED_REVIEW_SESSION_KEY);
  store.setActiveReviewSessionCards(ids);
  store.setIsReviewMode(true);
  return true;
}

interface ExtraReviewCheck {
  /** Words whose cards were looked up. */
  checked: ReadonlySet<string>;
  /** Those whose cards exist (the rest were deleted). */
  found: ReadonlySet<string>;
}

const NOTHING_CHECKED: ExtraReviewCheck = { checked: new Set(), found: new Set() };

/**
 * How many words the next extra round can ask (up to 10). Words that fall due during the round count too, and only
 * those are looked up, so an answer never sets off a new lookup. 0 until the words' cards are found: some may be deleted.
 */
export function useExtraReviewCount(enabled: boolean): number {
  const srsData = useAppStore((state) => (enabled ? state.srsData : null));
  const plan = useAppStore((state) => (enabled ? state.dailyReviewPlan : null));
  const [check, setCheck] = useState(NOTHING_CHECKED);
  // Recomputed after each answer (srsData changes), so the end screen sees the words due by then, and when a minute
  // has passed (words fall due while the Library stays open).
  const minute = Math.floor(Date.now() / 60_000);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `minute` is the clock input
  const ids = useMemo(() => (srsData ? extraReviewIds(srsData, plan) : []), [plan, srsData, minute]);
  // JSON, not a comma join: a saved word's id is the word itself.
  const uncheckedKey = useMemo(() => JSON.stringify(ids.filter((id) => !check.checked.has(id))), [check, ids]);
  // A lookup still running when the round's words change (an answer) still counts, and isn't asked twice;
  // one from before a reset doesn't count.
  const resetsRef = useRef(0);
  const pendingRef = useRef(new Set<string>());
  useEffect(() => {
    if (!enabled) { resetsRef.current += 1; pendingRef.current = new Set(); setCheck(NOTHING_CHECKED); return; }
    const pending = pendingRef.current;
    const unchecked = (JSON.parse(uncheckedKey) as string[]).filter((id) => !pending.has(id));
    if (unchecked.length === 0) return;
    const resets = resetsRef.current;
    unchecked.forEach((id) => pending.add(id));
    resolveReviewCards(unchecked).then(
      ({ pool, knownIds }) => {
        if (resets !== resetsRef.current) return;
        const found = pool.map((card) => card.id);
        // A word whose book couldn't load (offline) is neither found nor gone: looked up again a minute later or
        // when the due words change.
        const settled = unchecked.filter((id) => found.includes(id) || !knownIds.has(id));
        setCheck((previous) => ({
          checked: new Set([...previous.checked, ...settled]),
          found: new Set([...previous.found, ...found]),
        }));
      },
      () => { /* Their cards can't load (offline): tried again a minute later or when the due words change. */ },
    ).finally(() => unchecked.forEach((id) => pending.delete(id)));
    // Only words not yet checked are looked up, so the minute adds no lookups once they all are.
  }, [enabled, uncheckedKey, minute]);
  return useMemo(() => Math.min(EXTRA_REVIEW_WORDS, ids.filter((id) => check.found.has(id)).length), [check, ids]);
}

/** Whether a review deck's answers count toward today's daily review (not an extra round). */
export function useCountsAsDailyReview(isReviewDeck: boolean): boolean {
  const plan = useAppStore((state) => state.dailyReviewPlan);
  const pinned = useAppStore((state) => state.activeReviewSessionCards);
  return isReviewDeck && !isExtraDailyReview(plan, pinned);
}

/**
 * Today's review is done once its session ends with nothing left to fix (flashcards and quiz alike) and every planned
 * word was in it (`finishedDailyReview`).
 */
export function useCompleteDailyReview(isReviewDeck: boolean, sessionDone: boolean) {
  const plan = useAppStore((state) => state.dailyReviewPlan);
  useEffect(() => {
    if (!isReviewDeck || !sessionDone) return;
    const finished = finishedDailyReview(plan);
    if (finished) useAppStore.getState().setDailyReviewPlan(finished);
  }, [isReviewDeck, plan, sessionDone]);
}

const DISTRACTOR_LIMIT = 60;
const NONE: Flashcard[] = [];

/**
 * The books a review quiz takes its extra options from: those its course words are in (already loaded for the
 * review). Saved and own words borrow the books of the course words they match, else the learner's current book.
 */
export function distractorBooks(cards: readonly Flashcard[], activeBookId: number): number[] {
  const course = cards.map((card) => vocabularyPackBook(card.id)).filter((book): book is number => book !== null);
  const matched = cards.map((card) => card.bookId).filter((book) => book > 0);
  return [...new Set(course.length ? course : matched.length ? matched : [activeBookId])].sort((a, b) => a - b);
}

/**
 * Wrong-answer options for a review quiz. Today's due words can be as few as one or two, too few to build
 * choices from, so other words the learner has studied (then words from the same lessons) join as options. They are
 * never asked themselves. Null while they load: the quiz plans its questions once, so it waits for them.
 */
export function useReviewDistractors(enabled: boolean, cards: readonly Flashcard[]): Flashcard[] | null {
  const activeBookId = useAppStore((state) => state.activeBookId);
  const idsKey = enabled ? cards.map((card) => card.id).join(',') : '';
  const booksKey = enabled ? distractorBooks(cards, activeBookId).join(',') : '';
  const [extra, setExtra] = useState<{ key: string; cards: Flashcard[] } | null>(null);
  useEffect(() => {
    if (!idsKey) return;
    let live = true;
    const asked = new Set(idsKey.split(','));
    // A book that can't load (offline, a network hiccup) is left out, not a rejection: the quiz still starts, with
    // the due words as their own options, instead of waiting for them forever.
    void fetchVocabularyBooks(booksKey.split(',').map(Number)).then((books) => {
      if (!live) return;
      const rows = [...books.values()].flat();
      const learned = new Set(useAppStore.getState().learnedCards);
      const lessons = new Set([...asked].map((id) => id.match(/^B\d+L\d+/)?.[0]).filter(Boolean));
      const rank = (id: string) => (learned.has(id) ? 0 : lessons.has(id.match(/^B\d+L\d+/)?.[0]) ? 1 : 2);
      const picked = rows.map((row) => String(row.id))
        .filter((id) => !asked.has(id) && rank(id) < 2)
        .sort((a, b) => rank(a) - rank(b))
        .slice(0, DISTRACTOR_LIMIT);
      const keep = new Set(picked);
      setExtra({ key: idsKey, cards: prepareVocabulary(rows.filter((row) => keep.has(String(row.id)))) });
    }).catch(() => { if (live) setExtra({ key: idsKey, cards: [] }); });
    return () => { live = false; };
  }, [idsKey, booksKey]);
  if (!idsKey) return NONE;
  return extra?.key === idsKey ? extra.cards : null;
}
