import type { Flashcard } from '../../data/flashcards';

/**
 * Deck exclusions are curation: "which vocab do I want in my deck for this
 * selection?" They are keyed by the deck identity the session uses
 * (`getDeckIdentityKey` in `lessonPartSelection.ts`), so switching part
 * segments in the header naturally creates (and remembers) separate lists.
 */

/** Whether a card still exists: `has` is false only for a card known to be gone. */
export type KnownIds = Pick<ReadonlySet<string>, 'has'>;

/** Returns cards minus the excluded ids. Keeps the original order. */
export function filterDeckByExclusions(
  cards: Flashcard[],
  excludedIds: ReadonlySet<string>,
): Flashcard[] {
  if (excludedIds.size === 0) return cards;
  return cards.filter((card) => !excludedIds.has(card.id));
}

/**
 * Drops exclusion ids that no longer exist in the deck source. Used when a
 * card is deleted (library folders), removed from the vocabulary, or — for
 * the starred deck — unfavorited and later re-favorited under the same id.
 *
 * BEWARE: for the review deck, `knownIds` must answer for ALL vocabulary ids,
 * never just the due set — a card that is merely not-due today (or whose book
 * couldn't load) must keep its exclusion for when it becomes due again.
 */
export function pruneExcludedIds(
  excludedIds: string[],
  knownIds: KnownIds,
): string[] {
  if (excludedIds.length === 0) return excludedIds;
  return excludedIds.filter((id) => knownIds.has(id));
}
