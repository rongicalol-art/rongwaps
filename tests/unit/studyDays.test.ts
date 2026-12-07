import assert from 'node:assert/strict';
import test from 'node:test';
import { computeStreak, streakMomentDue } from '../../src/utils/srs/profileStats';
import { EMPTY_REVIEW_ARCHIVE } from '../../src/utils/srs/reviewEvents';
import { addStudyDay, mergeStudyDays, studyTimes } from '../../src/utils/srs/studyDays';
import { mergeLessonProgress } from '../../src/utils/lesson/lessonCompletion';
import { buildMetadataPayload, hasMetadataChanged } from '../../src/utils/sync/cloudSyncTransforms';
import { useAppStore } from '../../src/store/useAppStore';

const at = (day: number, hour = 12) => +new Date(2026, 11, day, hour);

test('a day with only grammar, a reading or sentences keeps the streak', () => {
  // Cards on the 1st-3rd, a grammar page alone on the 4th, cards again on the 5th.
  const reviewEvents = [1, 2, 3, 5].map((day) => ({ reviewedAt: at(day) }));
  const withoutGrammar = computeStreak(studyTimes({ reviewEvents, reviewArchive: EMPTY_REVIEW_ARCHIVE, studyDays: [] }), at(5, 20));
  const withGrammar = computeStreak(studyTimes({ reviewEvents, reviewArchive: EMPTY_REVIEW_ARCHIVE, studyDays: [at(4, 9)] }), at(5, 20));
  assert.equal(withoutGrammar.streak, 4, 'the 4th is used as the week’s rest day');
  assert.equal(withGrammar.streak, 5);
  // Archived days count as before.
  const archive = { count: 3, firstAt: at(1), days: [at(1), at(2), at(3)] };
  assert.equal(computeStreak(studyTimes({ reviewEvents: [{ reviewedAt: at(5) }], reviewArchive: archive, studyDays: [at(4)] }), at(5, 20)).streak, 5);
});

test('the streak moment is due after the day’s first finished grammar page', () => {
  const source = { reviewEvents: [{ reviewedAt: at(6) }], reviewArchive: EMPTY_REVIEW_ARCHIVE, studyDays: [at(7, 8)] };
  const due = streakMomentDue(studyTimes(source), null, at(7, 9));
  assert.equal(due?.streak, 2);
  assert.equal(streakMomentDue(studyTimes({ ...source, studyDays: [] }), null, at(7, 9)), null);
});

test('study days keep one time per local day and merge as a union across devices', () => {
  const days = addStudyDay([], at(3, 9));
  assert.equal(addStudyDay(days, at(3, 22)), days, 'same day: same array (nothing to save)');
  assert.deepEqual(addStudyDay(days, at(4, 1)), [at(3, 9), at(4, 1)]);

  assert.deepEqual(mergeStudyDays([at(3)], [at(3, 20), at(1), 'x', -5, Number.NaN, at(1, 18)]), [at(1), at(3)]);
  assert.equal(mergeStudyDays([at(3)], [at(3, 8)]), null);
  assert.equal(mergeStudyDays([at(3)], undefined), null);

  const local = { readReadingIds: [], lessonDoneMarks: {}, studyDays: [at(3)] };
  assert.deepEqual(mergeLessonProgress(local, { studyDays: [at(2)] }), { studyDays: [at(2), at(3)] });
  assert.deepEqual(mergeLessonProgress(local, {}), {});
});

test('study days sync inside the settings blob, left out while empty', () => {
  const store = {
    favorites: [], activeBookId: 1, characterPreference: 'traditional' as const, selectedLessonParts: {}, selectedBooks: [1],
    startedPartIds: [], completedPageIds: [], completedPartIds: [], readReadingIds: [], lessonDoneMarks: {},
  };
  const empty = buildMetadataPayload({ ...store, studyDays: [] });
  assert.equal('studyDays' in empty.grammarProgress, false);
  // An account that never finished anything without cards does not re-upload its settings.
  assert.equal(hasMetadataChanged(JSON.parse(JSON.stringify(empty)), buildMetadataPayload(store)), false);
  const withDay = buildMetadataPayload({ ...store, studyDays: [at(3)] });
  assert.deepEqual(withDay.grammarProgress.studyDays, [at(3)]);
  assert.equal(hasMetadataChanged(JSON.parse(JSON.stringify(empty)), withDay), true);
});

test('recording a study day in the store, and a progress reset clears it', () => {
  useAppStore.getState().resetAccountScopedState();
  useAppStore.getState().recordStudyDay();
  const first = useAppStore.getState().studyDays;
  assert.equal(first.length, 1);
  useAppStore.getState().recordStudyDay();
  assert.equal(useAppStore.getState().studyDays, first);
  useAppStore.getState().resetLessonProgress();
  assert.deepEqual(useAppStore.getState().studyDays, []);
});
