import type { Flashcard } from '../../data/flashcards';
import { parseVocabularyId } from '../vocabulary/vocabularyId';

export interface CurriculumPosition {
  bookId: number;
  lessonId: number;
  partId: number;
  itemId?: number;
}

/** Books and parts count from 1, lessons from 0: Lesson 0 is Book 1's Introduction. */
const isPlace = ({ bookId, lessonId, partId }: CurriculumPosition) =>
  [bookId, lessonId, partId].every(Number.isSafeInteger) && bookId > 0 && lessonId >= 0 && partId > 0;

export function getCardPosition(card: Pick<Flashcard, 'id' | 'bookId' | 'lessonId' | 'partId'>): CurriculumPosition | null {
  const parsed = parseVocabularyId(card.id);
  const position = {
    bookId: card.bookId || parsed?.bookId || 0,
    lessonId: card.lessonId || parsed?.lessonId || 0,
    partId: card.partId || parsed?.partId || 0,
    itemId: parsed?.itemId,
  };
  return isPlace(position) ? position : null;
}

export function getIdPosition(id: string): CurriculumPosition | null {
  const parsed = parseVocabularyId(id);
  return parsed && isPlace(parsed) ? parsed : null;
}

/**
 * Whether a source card sits at or before the target's curriculum position.
 * This no longer gates inclusion — later sources still appear — it decides
 * whether the source ranks as "previous" (rank 4) or "other" (rank 5).
 * Examples from later books, lessons, or Parts are never dropped.
 */
export function isExampleSourceAvailable(targetCardId: string, sourceCard: Flashcard): boolean {
  const target = getIdPosition(targetCardId);
  const source = getCardPosition(sourceCard);
  if (!target || !source) return false;

  if (source.bookId !== target.bookId) return source.bookId < target.bookId;
  if (source.lessonId !== target.lessonId) return source.lessonId < target.lessonId;
  return source.partId <= target.partId;
}


