import assert from 'node:assert/strict';
import test from 'node:test';
import type { Flashcard } from '../../src/data/flashcards';
import { prepareQuizPlan } from '../../src/services/quizPlanner';
import { translateContent } from '../../src/utils/helpText';
import type { QuizTypeId } from '../../src/utils/vocabulary/quizDirector';
import { sharedQuizText } from '../../src/utils/vocabulary/sharedQuiz';
import { prepareVocabulary } from '../../src/utils/vocabulary/vocabularyMapping';
import { readJson } from '../acceptance_helpers';

/** The words of Book 2, Lessons 1-4, as a learner reading in this language has them. */
function deckIn(language: 'en' | 'id' | 'vi'): Flashcard[] {
  const { items } = readJson<{ items: Array<{ id: string }> }>('public/data/vocabulary/book-2.json');
  const words: Record<string, string> = language === 'en' ? {} : readJson<{ words: Record<string, string> }>(`public/data/help/${language}/cards-2.json`).words;
  const rows = items.filter(({ id }) => /^B2L0[1-4]-/.test(id));
  translateContent(rows, { word: (id) => words[id], text: () => undefined });
  return prepareVocabulary(rows);
}

async function raceIn(cards: Flashcard[], seed: string, types: QuizTypeId[]): Promise<string> {
  const options = { seed, types, reviewPass: false, extraCards: cards, shared: true };
  return sharedQuizText(seed, types, cards, await prepareQuizPlan(cards, options, new AbortController().signal));
}

test('players who read in different languages get the same race', async () => {
  const [english, indonesian, vietnamese] = (['en', 'id', 'vi'] as const).map(deckIn);
  assert.notEqual(indonesian[0].back, english[0].back);
  for (const [seed, types] of [['A1', []], ['B2', ['meaning', 'hanzi']], ['C3', ['match', 'build']]] as Array<[string, QuizTypeId[]]>) {
    const race = await raceIn(english, seed, types);
    assert.equal(await raceIn(indonesian, seed, types), race);
    assert.equal(await raceIn(vietnamese, seed, types), race);
  }
});

test('a race still shows each player the meaning in their own language', async () => {
  const cards = deckIn('id');
  const [beat] = await prepareQuizPlan(cards, { seed: 'A1', reviewPass: false, shared: true }, new AbortController().signal);
  assert.strictEqual(beat.cards[0], cards.find(({ id }) => id === beat.cards[0].id));
  assert.notEqual(beat.cards[0].back, beat.cards[0].authored?.back);
});

test('a round of one’s own is planned on the meanings it shows', async () => {
  const word = (id: string, front: string, back: string, english: string): Flashcard => ({ id, front, back, authored: { back: english }, bookId: 2, lessonId: 1 });
  // Two words that read the same here must not be offered together, though their English differs.
  const cards = [word('a', '價錢', 'harga', 'the price'), word('b', '價格', 'harga', 'price'), word('c', '房租', 'uang sewa', 'rent'), word('d', '門票', 'tiket masuk', 'admission ticket')];
  for (let round = 0; round < 20; round += 1) {
    const beats = await prepareQuizPlan(cards, { seed: `r${round}`, types: ['meaning'], reviewPass: false }, new AbortController().signal);
    for (const { options = [] } of beats) assert.equal(new Set(options.map(({ back }) => back)).size, options.length);
  }
});
