import { isCardInPartSelection } from '../utils/lesson/lessonPartSelection';
import type { Flashcard } from '../data/flashcards';
import { fetchVocabulary, prepareVocabulary } from './vocabularyService';
import { getCourseVocabLookupMap } from './courseVocabLookup';
import { fetchAllVocabularyPacks, getPackManifest, loadStudyCards } from './contentPacks';
import { getDictionaryEntriesBatch } from './dictionaryService';
import { useAppStore } from '../store/useAppStore';
import { flashcardService } from './flashcardService';
import { buildReviewSession, createDailyReviewPlan, dailyReviewGoal, EXTRA_REVIEW_WORDS, reviewDay } from '../utils/srs/reviewSession';
import type { SRSData } from '../utils/srs/srsEngine';
import type { LessonPartSelectionMap } from '../types/models';
import {
  mapStarredEntriesToFlashcards,
  mapCustomCardsToFlashcards,
  filterCurriculumCards,
  deriveLocalDueCardIds,
} from '../utils/vocabulary/activityDataDerivations';

/** The cards behind review ids: a word that was deleted or can't be read any more has none. */
export async function resolveReviewCards(ids: readonly string[]): Promise<{ pool: Flashcard[]; knownIds: Set<string> | null }> {
  const store = useAppStore.getState();
  const idSet = new Set(ids);
  const courseRows = await fetchAllVocabularyPacks();
  const course = courseRows ? prepareVocabulary(courseRows.filter(row => idSet.has(String(row.id)))) : [];
  const savedIds = ids.filter(id => id.startsWith('star-')).map(id => id.slice(5));
  const customIds = ids.filter(id => id.startsWith('custom-')).map(id => id.slice(7));
  const vocabMap = savedIds.length || customIds.length ? await getCourseVocabLookupMap() : new Map<string, Flashcard>();
  const saved = savedIds.length ? mapStarredEntriesToFlashcards(savedIds, await getDictionaryEntriesBatch(savedIds), vocabMap).cards : [];
  const customRows = customIds.length && store.currentUser
    ? await flashcardService.getReviewCards(store.currentUser.id, customIds)
    : store.localFlashcards.filter(card => customIds.includes(card.id));
  const custom = customRows.flatMap(card => mapCustomCardsToFlashcards([card], vocabMap, card.folderId || 'custom').cards);
  const pool = [...course, ...saved, ...custom];
  return {
    pool,
    knownIds: courseRows ? new Set([...courseRows.map(row => String(row.id)), ...saved.map(c => c.id), ...custom.map(c => c.id)]) : null,
  };
}

export async function loadReviewDeck(
  srsData: Record<string, SRSData>,
  pinnedIds: string[] | null,
): Promise<{ cards: Flashcard[]; knownIds: Set<string> | null }> {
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
  const plan = existingPlan ?? createDailyReviewPlan(pool, srsData, store.reviewEvents, null);
  const extraCards = extraReview
    ? buildReviewSession(pool, srsData, EXTRA_REVIEW_WORDS)
    : null;
  // Removed or inaccessible cards must not create a phantom empty session.
  const resolved = new Set(pool.map(card => card.id));
  const cardIds = (extraCards?.map(card => card.id) ?? plan.cardIds).filter(id => resolved.has(id));
  if (!extraReview) {
    const updatedPlan = { ...plan, cardIds };
    if (updatedPlan.cardIds.length === 0 && Object.keys(updatedPlan.answers).length > 0) updatedPlan.completed = true;
    useAppStore.getState().setDailyReviewPlan(updatedPlan);
  } else if (useAppStore.getState().dailyReviewPlan?.day !== plan.day) {
    // Today's review was finished on another device: keep its plan, so this round is known to be extra.
    useAppStore.getState().setDailyReviewPlan(plan);
  }
  const order = new Map(cardIds.map((id, index) => [id, index]));
  return {
    cards: plan.completed && !extraReview ? [] : pool.filter(card => order.has(card.id)).sort((a,b) => order.get(a.id)! - order.get(b.id)!),
    knownIds,
  };
}

export async function fetchStarredDeckData(
  favorites: string[],
): Promise<{ cards: Flashcard[]; knownIds: Set<string> }> {
  if (favorites.length === 0) {
    return { cards: [], knownIds: new Set() };
  }
  const [batchResults, vocabMap] = await Promise.all([
    getDictionaryEntriesBatch(favorites),
    getCourseVocabLookupMap().catch(() => new Map<string, Flashcard>()),
  ]);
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
