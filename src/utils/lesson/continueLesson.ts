import type { CourseLessonProgress } from '../../types/models';

/** How far the lesson is, 0–1: each activity (words, grammar, reading) counts equally; done is full. */
export function lessonFraction(lesson: Pick<CourseLessonProgress, 'isFullyCompleted' | 'activityBars'>): number {
  if (lesson.isFullyCompleted) return 1;
  const bars = lesson.activityBars;
  return bars.length ? bars.reduce((sum, bar) => sum + bar.fraction, 0) / bars.length : 0;
}

/** The Learn button's verb: a lesson under way is continued; a new or finished one is started. */
export function startVerb(lesson: Pick<CourseLessonProgress, 'isFullyCompleted' | 'activityBars'>): 'Start' | 'Continue' {
  return !lesson.isFullyCompleted && lessonFraction(lesson) > 0 ? 'Continue' : 'Start';
}

/** The first open, unfinished lesson after this one; null when nothing is left after it. */
export function nextLessonAfter(
  lessons: { id: number; isLocked: boolean; isCompleted: boolean }[],
  lessonId: number,
): number | null {
  return lessons.find((lesson) => lesson.id > lessonId && !lesson.isLocked && !lesson.isCompleted)?.id ?? null;
}
