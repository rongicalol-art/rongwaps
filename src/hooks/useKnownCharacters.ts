import { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import { fetchVocabularyBooks, vocabularyPackBook } from '../services/contentPacks';
import { prepareVocabulary } from '../services/vocabularyService';
import type { Flashcard } from '../data/flashcards';

export interface KnownCharacters {
  /** Course cards of the books the learner has passed words in; null until loaded. */
  courseCards: Flashcard[] | null;
  /** Ids of course words the learner has passed. */
  learnedIds: Set<string>;
  /** Characters inside passed course words. */
  chars: Set<string>;
}

/**
 * What the learner already knows, derived from passed course words
 * (`learnedCards`). A character is known once any passed word contains it.
 * Only the books holding passed words load; a book that can't load counts nothing until it can.
 */
export function useKnownCharacters(): KnownCharacters {
  const learnedCards = useAppStore((state) => state.learnedCards);
  const booksKey = useMemo(
    () => [...new Set(learnedCards.map(vocabularyPackBook).filter((book): book is number => book !== null))].sort((a, b) => a - b).join(','),
    [learnedCards],
  );
  // While a newly reached book loads, the books already loaded still count.
  const [courseCards, setCourseCards] = useState<Flashcard[] | null>(null);

  useEffect(() => {
    let active = true;
    fetchVocabularyBooks(booksKey ? booksKey.split(',').map(Number) : [])
      .then((books) => {
        if (active) setCourseCards(prepareVocabulary([...books.values()].flat()).filter((card) => card.source !== 'dictionary'));
      })
      .catch(() => {
        if (active) setCourseCards([]);
      });
    return () => {
      active = false;
    };
  }, [booksKey]);

  return useMemo(() => {
    const learnedIds = new Set(learnedCards);
    const chars = new Set<string>();
    for (const card of courseCards ?? []) {
      if (learnedIds.has(card.id)) for (const char of card.front) chars.add(char);
    }
    return { courseCards, learnedIds, chars };
  }, [courseCards, learnedCards]);
}
