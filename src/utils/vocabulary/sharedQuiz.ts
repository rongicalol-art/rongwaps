import type { Flashcard } from '../../data/flashcards';
import type { QuizBeat, QuizTypeId } from './quizDirector';

/**
 * Everything the players of a race must have in common, as one text; a race starts when its hash is the same for all.
 * The meanings in it are the English ones, since each player reads in a language of their own.
 */
export function sharedQuizText(seed: string, types: readonly QuizTypeId[], cards: readonly Flashcard[], beats: readonly QuizBeat[]): string {
  const describe = (card: Flashcard) => {
    const { back, simple } = card.authored ?? card;
    return [card.id, card.bookId, card.lessonId, card.partId ?? null, card.front, back, simple ?? null, card.pinyin ?? null,
      card.audio ?? null, card.traditional ?? null, card.simplified ?? null];
  };
  return JSON.stringify({
    seed,
    types,
    deck: [...cards].sort((a, b) => a.id.localeCompare(b.id)).map(describe),
    beats: beats.map((question) => ({
      format: question.format,
      cards: question.cards.map(describe),
      options: question.options?.map(describe),
      tiles: question.tiles ?? null,
    })),
  });
}
