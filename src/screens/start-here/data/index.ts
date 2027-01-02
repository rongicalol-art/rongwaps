import { CHAPTER_1 } from './chapter1';
import { CHAPTER_2 } from './chapter2';
import { CHAPTER_3 } from './chapter3';
import type { Chapter, StartHereLesson } from './types';

export { READY_CHECK, READY_CHECK_PASS } from './readyCheck';

export const START_HERE_LESSONS: StartHereLesson[] = [...CHAPTER_1, ...CHAPTER_2, ...CHAPTER_3];

export const START_HERE_CHAPTERS: Chapter[] = [
  { id: 1, title: 'How Chinese works' },
  { id: 2, title: 'The sounds' },
  { id: 3, title: 'Your first words' },
];
