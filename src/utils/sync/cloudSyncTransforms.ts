import { normalizeProfileSettings, PROFILE_PERSISTED_KEYS, type ProfileSettings } from '../../store/slices/profileSlice';
import { GRAMMAR_PROGRESS_PERSISTED_KEYS, type GrammarProgressState } from '../../store/slices/grammarProgressSlice';
import { LESSON_PROGRESS_SYNCED_KEYS, type LessonProgressState } from '../../store/slices/lessonProgressSlice';
import { LESSON_TEST_SYNCED_KEYS, type LessonTestState } from '../../store/slices/lessonTestSlice';
import { MOCK_TEST_SYNCED_KEYS, type MockTestState } from '../../store/slices/mockTestSlice';
/**
 * Pure transformations and payload builders for cloud synchronization.
 *
 * Keeps wire shape, delta computation, and snapshot formatting pure and
 * free of React dependencies or store subscriptions.
 */

import type { SRSData } from '../srs/srsEngine';
import { isSameSrsData } from '../srs/srsRowMapping';
import { getSelectedLessonIds } from '../lesson/lessonPartSelection';
import type { AppStoreData } from '../../store/useAppStore';
import type { LessonPartSelectionMap } from '../../types/models';

export interface CloudSaveSnapshot {
  userId: string;
  store: AppStoreData;
  deltaSrsData: Record<string, SRSData>;
}

export function computeSrsDelta(
  previous: Record<string, SRSData> | null,
  current: Record<string, SRSData>,
): Record<string, SRSData> {
  // First sync for this user (never pulled/saved): send everything.
  if (!previous) return current;

  const delta: Record<string, SRSData> = {};
  for (const [key, value] of Object.entries(current)) {
    const prev = previous[key];
    if (!prev || !isSameSrsData(prev, value)) {
      delta[key] = value;
    }
  }
  return delta;
}

/**
 * The synced preferences stored in `user_profiles.settings`. A type alias
 * (not an interface) so it is assignable to the jsonb column type.
 *
 * Device-local UI state (active tab, per-deck resume points) is deliberately
 * not synced: it changed on every tap/swipe, forcing a settings write per
 * session step. Old rows may still carry those keys; they are ignored on read.
 */
/** Grammar completion; synced inside the settings blob (see mergeGrammarProgress). */
export type GrammarProgress = Pick<GrammarProgressState, (typeof GRAMMAR_PROGRESS_PERSISTED_KEYS)[number]>;
/** Readings read, lessons marked done and study days; synced in the same blob (see mergeLessonProgress). */
export type LessonProgress = Pick<LessonProgressState, (typeof LESSON_PROGRESS_SYNCED_KEYS)[number]>;
/** Lesson test scores; same blob, so a progress reset clears them too (see mergeLessonTests). */
export type LessonTestProgress = Pick<LessonTestState, (typeof LESSON_TEST_SYNCED_KEYS)[number]>;
/** Mock test results; same blob again (see mergeMockTests). */
export type MockTestProgress = Pick<MockTestState, (typeof MOCK_TEST_SYNCED_KEYS)[number]>;

export type CloudMetadataPayload = ProfileSettings & {
  favorites: string[];
  activeBookId: number;
  characterPreference: 'traditional' | 'simplified';
  selectedLessons: number[];
  selectedBooks: number[];
  // Lesson progress rides in `grammarProgress`: the server's progress reset already clears that key.
  grammarProgress: GrammarProgress & Omit<LessonProgress, 'studyDays'> & Partial<Pick<LessonProgress, 'studyDays'> & LessonTestProgress & MockTestProgress>;
};

const METADATA_KEYS = [
  ...PROFILE_PERSISTED_KEYS,
  'favorites',
  'activeBookId',
  'characterPreference',
  'selectedLessons',
  'selectedBooks',
  'grammarProgress',
] as const satisfies readonly (keyof CloudMetadataPayload)[];

export function buildMetadataPayload(store: Partial<ProfileSettings> & GrammarProgress & Partial<LessonProgress> & Partial<LessonTestProgress> & Partial<MockTestProgress> & {
  favorites: string[];
  activeBookId: number;
  characterPreference: 'traditional' | 'simplified';
  selectedLessonParts: LessonPartSelectionMap;
  selectedBooks: number[];
}): CloudMetadataPayload {
  return {
    ...normalizeProfileSettings(store),
    favorites: store.favorites,
    activeBookId: store.activeBookId,
    characterPreference: store.characterPreference,
    selectedLessons: getSelectedLessonIds(store.selectedLessonParts, store.activeBookId),
    selectedBooks: store.selectedBooks,
    grammarProgress: {
      startedPartIds: store.startedPartIds,
      completedPageIds: store.completedPageIds,
      completedPartIds: store.completedPartIds,
      readReadingIds: store.readReadingIds ?? [],
      lessonDoneMarks: store.lessonDoneMarks ?? {},
      // Left out while empty, so existing accounts don't all upload their settings just to add `[]` / `{}`.
      ...(store.studyDays?.length ? { studyDays: store.studyDays } : {}),
      // Left out while empty, so an account with no tests taken does not upload its settings just to add `{}`.
      ...(store.lessonTests && Object.keys(store.lessonTests).length > 0 ? { lessonTests: store.lessonTests } : {}),
      ...(store.mockTests && store.mockTests.length > 0 ? { mockTests: store.mockTests } : {}),
    },
  };
}

/** JSON with object keys sorted, so jsonb key order never reads as a change. */
function stableJson(value: unknown): string | undefined {
  return JSON.stringify(value, (_key, nested: unknown) => {
    if (!nested || typeof nested !== 'object' || Array.isArray(nested)) return nested;
    return Object.fromEntries(
      Object.entries(nested).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  });
}

/**
 * True when the payload differs from the last settings known to be on the
 * server (the pulled or last-saved object). Null means nothing is known yet.
 */
export function hasMetadataChanged(
  synced: Record<string, unknown> | null,
  payload: CloudMetadataPayload,
): boolean {
  if (!synced) return true;
  const normalized: Record<string, unknown> = { ...synced, ...normalizeProfileSettings(synced) };
  return METADATA_KEYS.some((key) => stableJson(normalized[key]) !== stableJson(payload[key]));
}

export const AUTO_SAVE_TRIGGER_SLICES = [
  ...PROFILE_PERSISTED_KEYS,
  'activeBookId',
  'characterPreference',
  'favorites',
  'learnedCards',
  'selectedBooks',
  'selectedLessonParts',
  'srsData',
  'pendingReviewEvents',
  ...GRAMMAR_PROGRESS_PERSISTED_KEYS,
  ...LESSON_PROGRESS_SYNCED_KEYS,
  ...LESSON_TEST_SYNCED_KEYS,
  ...MOCK_TEST_SYNCED_KEYS,
] as const satisfies readonly (keyof AppStoreData)[];
