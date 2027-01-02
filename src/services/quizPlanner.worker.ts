import { planQuizIds, type PlanOptions } from '../utils/vocabulary/quizDirector';
import type { Flashcard } from '../data/flashcards';

self.onmessage = ({ data }: MessageEvent<{ cards: Flashcard[]; options: PlanOptions }>) => {
  try {
    self.postMessage({ beats: planQuizIds(data.cards, data.options) });
  } catch { self.postMessage({ error: 'Quiz preparation failed' }); }
};
