import assert from 'node:assert/strict';
import test from 'node:test';
import { nextLessonAfter, startVerb } from '../../src/utils/lesson/continueLesson';

const lesson = (id: number, isCompleted = false, isLocked = false) => ({ id, isCompleted, isLocked });

test('a finished lesson hands over to the next open, unfinished lesson', () => {
  assert.equal(nextLessonAfter([lesson(5), lesson(6, true), lesson(7)], 6), 7);
  assert.equal(nextLessonAfter([lesson(6, true), lesson(7, true), lesson(8)], 6), 8);
  assert.equal(nextLessonAfter([lesson(6, true), lesson(7, false, true), lesson(8)], 6), 8);
});

test('nothing follows the last lesson, and an earlier skipped lesson is never picked', () => {
  assert.equal(nextLessonAfter([lesson(3), lesson(16, true)], 16), null);
  assert.equal(nextLessonAfter([lesson(15, true), lesson(16, false, true)], 15), null);
});

test('Continue only while a lesson is under way', () => {
  const bars = (fraction: number) => [{ key: 'words' as const, fraction }, { key: 'grammar' as const, fraction: 0 }];
  assert.equal(startVerb({ isFullyCompleted: false, activityBars: bars(0) }), 'Start');
  assert.equal(startVerb({ isFullyCompleted: false, activityBars: bars(0.4) }), 'Continue');
  assert.equal(startVerb({ isFullyCompleted: true, activityBars: bars(0.4) }), 'Start');
  assert.equal(startVerb({ isFullyCompleted: false, activityBars: [] }), 'Start');
});
