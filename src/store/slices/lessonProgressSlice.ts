import { appendUniqueId } from '../../utils/lesson/lessonProgress';
import type { LessonDoneMark } from '../../utils/lesson/lessonCompletion';
import { addStudyDay } from '../../utils/srs/studyDays';

/**
 * What a lesson needs beyond cards and grammar: readings read to the end, lessons the learner
 * marked done by hand, and the days something without cards was finished (for the streak). Synced inside the settings blob's `grammarProgress` (see `mergeLessonProgress`),
 * so a progress reset clears it on the server like grammar completion.
 */
export interface LessonProgressState {
  /** Reading ids ("B3L01-R02") read to the end. Only grows (a reset clears it). */
  readReadingIds: string[];
  /** Lesson key ("b3l01") → the learner's own done mark; the newest mark wins across devices. */
  lessonDoneMarks: Record<string, LessonDoneMark>;
  /**
   * Books whose lessons were checked against the old done rule (all words + all grammar, before
   * readings counted). Device-local: each device checks once per book, after its first sync.
   */
  legacyDoneBooks: number[];
  /**
   * One time (ms) for each local day the learner finished a grammar page, a reading, a sentence deck or a lesson
   * test: study that leaves no card answer, so the streak still sees the day (see `studyTimes`). Only grows.
   */
  studyDays: number[];
  /** Finishing one thing without cards: today counts as a study day. */
  recordStudyDay: () => void;
  markReadingRead: (readingId: string) => void;
  setLessonDoneMark: (lessonKey: string, done: boolean) => void;
  /** Keeps lessons done that were done before readings counted: marks them, never overriding a mark. */
  keepLegacyLessonsDone: (bookId: number, lessonKeys: string[]) => void;
  resetLessonProgress: () => void;
}

type SetState = (
  partial:
    | Partial<LessonProgressState>
    | ((state: LessonProgressState) => Partial<LessonProgressState>),
) => void;

export function createLessonProgressSlice(set: SetState): LessonProgressState {
  return {
    readReadingIds: [],
    lessonDoneMarks: {},
    legacyDoneBooks: [],
    studyDays: [],
    recordStudyDay: () => set((state) => {
      const next = addStudyDay(state.studyDays, Date.now());
      return next === state.studyDays ? {} : { studyDays: next };
    }),
    keepLegacyLessonsDone: (bookId, lessonKeys) => set((state) => {
      if (state.legacyDoneBooks.includes(bookId)) return {};
      const at = new Date().toISOString();
      const added = lessonKeys.filter((key) => !state.lessonDoneMarks[key]);
      return {
        legacyDoneBooks: [...state.legacyDoneBooks, bookId],
        ...(added.length ? { lessonDoneMarks: { ...state.lessonDoneMarks, ...Object.fromEntries(added.map((key) => [key, { done: true, at }])) } } : {}),
      };
    }),
    markReadingRead: (readingId) => set((state) => {
      const next = appendUniqueId(state.readReadingIds, readingId);
      return next === state.readReadingIds ? {} : { readReadingIds: next };
    }),
    setLessonDoneMark: (lessonKey, done) => set((state) => ({
      lessonDoneMarks: { ...state.lessonDoneMarks, [lessonKey]: { done, at: new Date().toISOString() } },
    })),
    // After a reset nothing was done under the old rule either, so the check can stay recorded.
    resetLessonProgress: () => set({ readReadingIds: [], lessonDoneMarks: {}, studyDays: [] }),
  };
}

/** Synced: `readReadingIds`, `lessonDoneMarks` and `studyDays` (see cloudSyncTransforms). Local: `legacyDoneBooks`. */
export const LESSON_PROGRESS_PERSISTED_KEYS = ['readReadingIds', 'lessonDoneMarks', 'studyDays', 'legacyDoneBooks'] as const;
export const LESSON_PROGRESS_SYNCED_KEYS = ['readReadingIds', 'lessonDoneMarks', 'studyDays'] as const;

export const LESSON_PROGRESS_ACCOUNT_SWITCH_DEFAULTS = {
  readReadingIds: [],
  lessonDoneMarks: {},
  studyDays: [],
  legacyDoneBooks: [],
};
