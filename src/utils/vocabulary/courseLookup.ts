import type { Flashcard } from '../../data/flashcards';
import { cleanVocabText } from './vocabCleaner';
import { recordingLookupKey } from '../pinyin/pronunciationMatching';

/** One registration policy for deployed course metadata and the in-browser lookup. */
export function buildCourseVocabLookupMap(cards: readonly Flashcard[]): Map<string, Flashcard> {
  const map = new Map<string, Flashcard>();

  const register = (key: string | undefined, card: Flashcard) => {
    if (!key) return;
    const trimmed = key.trim();
    if (!trimmed) return;
    if (!map.has(trimmed)) map.set(trimmed, card);
    const readingKey = recordingLookupKey(trimmed, card.pinyin);
    if (readingKey && (!map.has(readingKey) || (!map.get(readingKey)?.audio && card.audio))) map.set(readingKey, card);
    const cleaned = cleanVocabText(trimmed);
    if (cleaned && !map.has(cleaned)) map.set(cleaned, card);
  };

  for (const card of cards) {
    register(card.front, card);
    register(card.traditional, card);
    register(card.simplified, card);
  }

  return map;
}

/** The plain keys `buildCourseVocabLookupMap` files a card under: each written form, trimmed and cleaned. */
function plainKeys(card: Flashcard): string[] {
  return [card.front, card.traditional, card.simplified].flatMap((form) => {
    const trimmed = form?.trim();
    return trimmed ? [trimmed, cleanVocabText(trimmed)].filter(Boolean) : [];
  });
}

/**
 * Which books hold each course word, under the lookup map's plain keys: bit n - 1 is set for Book n. A lookup of a
 * few words (saved words, word-building tiles) then loads only their books, and still finds every card it would
 * have found in all of them.
 */
export function buildCourseWordBooks(cards: readonly Flashcard[]): Record<string, number> {
  const books: Record<string, number> = {};
  for (const card of cards) {
    if (card.bookId < 1) continue;
    for (const key of plainKeys(card)) books[key] = (books[key] ?? 0) | (1 << (card.bookId - 1));
  }
  return books;
}

/** The books (from `buildCourseWordBooks`) that hold any of these words, in book order. */
export function courseWordBookIds(index: ReadonlyMap<string, number>, words: Iterable<string | undefined>): number[] {
  let mask = 0;
  for (const word of words) {
    const trimmed = word?.trim();
    if (trimmed) mask |= index.get(trimmed) ?? 0;
  }
  const books: number[] = [];
  for (let book = 1; mask >> (book - 1); book += 1) if (mask & (1 << (book - 1))) books.push(book);
  return books;
}
