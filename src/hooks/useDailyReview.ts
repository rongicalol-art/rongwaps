import { useEffect, useMemo, useState } from 'react';
import type { Flashcard } from '../data/flashcards';
import { resolveReviewCards } from '../services/activityDeckFetcher';
import { fetchAllVocabularyPacks } from '../services/contentPacks';
import { prepareVocabulary } from '../services/vocabularyService';
import { useAppStore } from '../store/useAppStore';
import { SHARED_REVIEW_SESSION_KEY } from '../utils/lesson/lessonPartSelection';
import { clearQuizSnapshot, getQuizResume } from '../utils/srs/resumeState';
import { EXTRA_REVIEW_WORDS, extraReviewIds, isExtraDailyReview } from '../utils/srs/reviewSession';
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

/** How many words the next extra round can ask (up to 10). 0 until the words' cards are found: some may be deleted. */
export function useExtraReviewCount(enabled: boolean): number {
  const srsData = useAppStore((state) => (enabled ? state.srsData : null));
  const plan = useAppStore((state) => (enabled ? state.dailyReviewPlan : null));
  const [available, setAvailable] = useState<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (!enabled) { setAvailable(null); return; }
    let live = true;
    const store = useAppStore.getState();
    resolveReviewCards(extraReviewIds(store.srsData, store.dailyReviewPlan)).then(
      ({ pool }) => { if (live) setAvailable(new Set(pool.map((card) => card.id))); },
      () => { /* Their cards can't load (offline): no round to offer. */ },
    );
    return () => { live = false; };
  }, [enabled]);
  return useMemo(() => (srsData && available
    ? Math.min(EXTRA_REVIEW_WORDS, extraReviewIds(srsData, plan).filter((id) => available.has(id)).length)
    : 0), [available, plan, srsData]);
}

/** Whether a review deck's answers count toward today's daily review (not an extra round). */
export function useCountsAsDailyReview(isReviewDeck: boolean): boolean {
  const plan = useAppStore((state) => state.dailyReviewPlan);
  const pinned = useAppStore((state) => state.activeReviewSessionCards);
  return isReviewDeck && !isExtraDailyReview(plan, pinned);
}

/** Today's review is done once its session ends with nothing left to fix (flashcards and quiz alike). */
export function useCompleteDailyReview(isReviewDeck: boolean, sessionDone: boolean) {
  const plan = useAppStore((state) => state.dailyReviewPlan);
  useEffect(() => {
    if (!isReviewDeck || !sessionDone || !plan || plan.completed) return;
    useAppStore.getState().setDailyReviewPlan({ ...plan, completed: true });
  }, [isReviewDeck, plan, sessionDone]);
}

const DISTRACTOR_LIMIT = 60;
const NONE: Flashcard[] = [];

/**
 * Wrong-answer options for a review quiz. Today's due words can be as few as one or two, too few to build
 * choices from, so other words the learner has studied (then words from the same lessons) join as options.
 * They are never asked themselves. Null while they load: the quiz plans its questions once, so it waits for them.
 */
export function useReviewDistractors(enabled: boolean, cards: readonly Flashcard[]): Flashcard[] | null {
  const idsKey = enabled ? cards.map((card) => card.id).join(',') : '';
  const [extra, setExtra] = useState<{ key: string; cards: Flashcard[] } | null>(null);
  useEffect(() => {
    if (!idsKey) return;
    let live = true;
    void fetchAllVocabularyPacks().then((rows) => {
      if (!live) return;
      // A book's words that can't load (offline, a network hiccup) resolve as null, not a rejection: the
      // quiz still starts, with the due words as their own options, instead of waiting for them forever.
      if (!rows) { setExtra({ key: idsKey, cards: [] }); return; }
      const asked = new Set(idsKey.split(','));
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
  }, [idsKey]);
  if (!idsKey) return NONE;
  return extra?.key === idsKey ? extra.cards : null;
}
