import { isCardInPartSelection } from '../utils/lesson/lessonPartSelection';
import type { Flashcard } from '../data/flashcards';
import { fetchVocabulary, prepareVocabulary } from './vocabularyService';
import { getCourseVocabForBooksOf, warmCourseVocabFor } from './courseVocabLookup';
import type { DBDictionaryEntry } from '../types/database';
import { fetchVocabularyBooksFor, getPackManifest, loadStudyCards, vocabularyPackBook } from './contentPacks';
import { getDictionaryEntriesBatch } from './dictionaryService';
import { useAppStore } from '../store/useAppStore';
import { flashcardService } from './flashcardService';
import { buildReviewSession, createDailyReviewPlan, dailyReviewGoal, EXTRA_REVIEW_WORDS, reviewDay } from '../utils/srs/reviewSession';
import type { SRSData } from '../utils/srs/srsEngine';
import type { KnownIds } from '../utils/srs/deckExclusions';
import type { LessonPartSelectionMap } from '../types/models';
import {
  mapStarredEntriesToFlashcards,
  mapCustomCardsToFlashcards,
  filterCurriculumCards,
  deriveLocalDueCardIds,
} from '../utils/vocabulary/activityDataDerivations';

/**
 * The cards behind review ids, loading only the books those words belong to. `knownIds.has(id)` is false only for a
 * word known to be gone (deleted): one whose book couldn't load, or that wasn't looked up, still counts as there.
 */
export async function resolveReviewCards(ids: readonly string[]): Promise<{ pool: Flashcard[]; knownIds: KnownIds }> {
  const store = useAppStore.getState();
  const idSet = new Set(ids);
  const savedIds = ids.filter(id => id.startsWith('star-')).map(id => id.slice(5));
  const customIds = ids.filter(id => id.startsWith('custom-')).map(id => id.slice(7));
  warmCourseVocabFor(savedIds);
  // Independent downloads, together: course books, saved words' entries, own cards.
  const [books, entries, customRows] = await Promise.all([
    fetchVocabularyBooksFor(ids),
    savedIds.length ? getDictionaryEntriesBatch(savedIds) : new Map<string, DBDictionaryEntry>(),
    customIds.length && store.currentUser
      ? flashcardService.getReviewCards(store.currentUser.id, customIds)
      : store.localFlashcards.filter(card => customIds.includes(card.id)),
  ]);
  const bookIds = new Set<string>();
  for (const rows of books.values()) for (const row of rows) bookIds.add(String(row.id));
  const course = prepareVocabulary([...books.values()].flat().filter(row => idSet.has(String(row.id))));
  // Course recordings for the learner's own words, from only the books those words are in.
  const vocabMap = savedIds.length || customIds.length
    ? await getCourseVocabForBooksOf([...savedIds, ...starredForms(entries), ...customRows.flatMap(card => [card.traditional, card.simplified])])
    : new Map<string, Flashcard>();
  const saved = mapStarredEntriesToFlashcards(savedIds, entries, vocabMap).cards;
  const custom = customRows.flatMap(card => mapCustomCardsToFlashcards([card], vocabMap, card.folderId || 'custom').cards);
  const pool = [...course, ...saved, ...custom];
  const found = new Set(pool.map(card => card.id));
  return {
    pool,
    knownIds: {
      has: (id) => {
        if (found.has(id) || bookIds.has(id)) return true;
        const book = vocabularyPackBook(id);
        return book === null ? !idSet.has(id) : !books.has(book);
      },
    },
  };
}

export async function loadReviewDeck(
  srsData: Record<string, SRSData>,
  pinnedIds: string[] | null,
): Promise<{ cards: Flashcard[]; knownIds: KnownIds | null }> {
  const store = useAppStore.getState();
  const activePinned = pinnedIds?.length ? pinnedIds : null;
  const goal = dailyReviewGoal(store.reviewEvents);
  let existingPlan = store.dailyReviewPlan?.day === reviewDay() && (store.dailyReviewPlan.cardIds.length || store.dailyReviewPlan.completed) ? store.dailyReviewPlan : null;
  const existingIds = existingPlan?.cardIds;
  const matchesPlan = Boolean(activePinned && existingIds && activePinned.length === existingIds.length && activePinned.every((id, index) => id === existingIds[index]));
  if (!existingPlan?.completed && activePinned && existingIds && !matchesPlan) existingPlan = null;
  const extraReview = Boolean(activePinned?.length && (existingPlan?.completed || (!existingPlan && goal.completed)) && !matchesPlan);
  const ids = activePinned ?? (existingPlan?.completed ? [] : existingPlan?.cardIds ?? deriveLocalDueCardIds(srsData));
  const { pool, knownIds } = await resolveReviewCards(ids);
  if ((useAppStore.getState().currentUser?.id ?? null) !== (store.currentUser?.id ?? null)) return { cards: [], knownIds: null };
  // Nothing loaded but words whose book couldn't: an error to retry, not an empty (or finished) review.
  if (!pool.length && ids.some(id => knownIds.has(id))) {
    throw new Error('Your review words couldn’t load. Check your connection, then try again.');
  }
  const plan = existingPlan ?? createDailyReviewPlan(pool, srsData, store.reviewEvents, null);
  const extraCards = extraReview
    ? buildReviewSession(pool, srsData, EXTRA_REVIEW_WORDS)
    : null;
  // Removed or inaccessible cards must not create a phantom empty session. A word whose book couldn't load stays in
  // today's plan for when it can.
  const resolved = new Set(pool.map(card => card.id));
  const cardIds = (extraCards?.map(card => card.id) ?? plan.cardIds).filter(id => resolved.has(id) || knownIds.has(id));
  if (!extraReview) {
    const updatedPlan = { ...plan, cardIds };
    if (updatedPlan.cardIds.length === 0 && Object.keys(updatedPlan.answers).length > 0) updatedPlan.completed = true;
    useAppStore.getState().setDailyReviewPlan(updatedPlan);
  } else if (useAppStore.getState().dailyReviewPlan?.day !== plan.day) {
    // Today's review was finished on another device: keep its plan, so this round is known to be extra.
    useAppStore.getState().setDailyReviewPlan(plan);
  }
  const order = new Map(cardIds.filter(id => resolved.has(id)).map((id, index) => [id, index]));
  return {
    cards: plan.completed && !extraReview ? [] : pool.filter(card => order.has(card.id)).sort((a,b) => order.get(a.id)! - order.get(b.id)!),
    knownIds,
  };
}

/** Both written forms of saved words' dictionary entries: a course match can be under either. */
const starredForms = (entries: Map<string, DBDictionaryEntry>) => [...entries.values()].flatMap(entry => [entry.traditional, entry.simplified]);

export async function fetchStarredDeckData(
  favorites: string[],
): Promise<{ cards: Flashcard[]; knownIds: Set<string> }> {
  if (favorites.length === 0) {
    return { cards: [], knownIds: new Set() };
  }
  warmCourseVocabFor(favorites);
  const batchResults = await getDictionaryEntriesBatch(favorites);
  const vocabMap = await getCourseVocabForBooksOf([...favorites, ...starredForms(batchResults)]);
  return mapStarredEntriesToFlashcards(favorites, batchResults, vocabMap);
}

export async function fetchCurriculumDeckData(
  activeBookId: number,
  selectedLessons: number[],
  selectedLessonParts: LessonPartSelectionMap,
): Promise<{ cards: Flashcard[]; knownIds: Set<string> }> {
  const manifest = await getPackManifest('study');
  const parts = (manifest.parts ?? []).filter(part => part.bookId === activeBookId
    && (!selectedLessons.length || selectedLessons.includes(part.lessonId) && isCardInPartSelection({ bookId: part.bookId, lessonId: part.lessonId, partId: part.partId } as Flashcard, selectedLessonParts)));
  const data = parts.reduce((sum, part) => sum + part.count, 0) > 128
    ? await fetchVocabulary(activeBookId)
    : await loadStudyCards(parts.map(part => part.key));
  return filterCurriculumCards(data, selectedLessons, selectedLessonParts);
}
