import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyWritingAttempt, gradeWriting, type WritingAttempt } from '../../src/screens/writing/writingGrade';
import { qualityToRating } from '../../src/utils/srs/srsEngine';
import { Rating } from 'ts-fsrs';

const attempt = (overrides: Partial<WritingAttempt>): WritingAttempt => ({ ...emptyWritingAttempt(), strokes: 12, ...overrides });

test('a clean write from memory is Easy', () => {
  assert.equal(gradeWriting(attempt({})), 5);
  assert.equal(qualityToRating(gradeWriting(attempt({}))), Rating.Easy);
});

test('tracing the outline is Good, never Easy, even with no mistakes', () => {
  assert.equal(gradeWriting(attempt({ traced: true })), 4);
});

test('watching the stroke order is Good, never Easy', () => {
  assert.equal(gradeWriting(attempt({ shown: true })), 4);
  assert.equal(gradeWriting(attempt({ shown: true, traced: true })), 4);
});

test('a slip or two from memory is Good', () => {
  assert.equal(gradeWriting(attempt({ mistakes: 1 })), 4);
  assert.equal(gradeWriting(attempt({ mistakes: 2 })), 4);
});

test('many mistakes are Hard, with or without help', () => {
  // 12 strokes: 3 mistakes is one for every 4 strokes.
  assert.equal(gradeWriting(attempt({ mistakes: 3 })), 3);
  assert.equal(gradeWriting(attempt({ mistakes: 3, traced: true })), 3);
  assert.equal(gradeWriting(attempt({ mistakes: 9, shown: true })), 3);
  assert.equal(qualityToRating(3), Rating.Hard);
});

test('a short word needs at least 2 mistakes to be Hard', () => {
  assert.equal(gradeWriting(attempt({ strokes: 2, mistakes: 1 })), 4);
  assert.equal(gradeWriting(attempt({ strokes: 2, mistakes: 2 })), 3);
});

test('a long word allows more slips before Hard', () => {
  assert.equal(gradeWriting(attempt({ strokes: 30, mistakes: 7 })), 4);
  assert.equal(gradeWriting(attempt({ strokes: 30, mistakes: 8 })), 3);
});

test('a word with no strokes to write is Good: nothing was recalled', () => {
  assert.equal(gradeWriting(emptyWritingAttempt()), 4);
});

test('writing never grades below Hard', () => {
  for (const mistakes of [0, 1, 5, 50]) {
    for (const strokes of [0, 1, 8, 40]) {
      for (const traced of [false, true]) {
        assert.ok(gradeWriting({ strokes, mistakes, traced, shown: false }) >= 3);
      }
    }
  }
});
