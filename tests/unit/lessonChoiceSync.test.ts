import assert from 'node:assert/strict';
import test from 'node:test';
import { knownAfterPull, knownAfterSave, lessonChoiceOf, lessonChoiceToSave, releaseWaitingChoice } from '../../src/utils/sync/lessonChoiceSync';

const here = { activeBookId: 1, selectedLessonParts: { '1:2': [2] } };
const mine = { activeBookId: 1, selectedLessons: [2] };
const theirs = { activeBookId: 1, selectedLessons: [9] };
const waiting = { lessonChoice: mine, waitingLessonChoice: theirs };

test('a choice waits only while practising, and only when nothing was chosen here since', () => {
  assert.deepEqual(knownAfterPull(theirs, here, { isAccountSwitch: false, base: mine, isPractising: true }), waiting);
  const settled = { lessonChoice: theirs, waitingLessonChoice: undefined };
  assert.deepEqual(knownAfterPull(theirs, here, { isAccountSwitch: false, base: mine }), settled);
  assert.deepEqual(knownAfterPull(theirs, here, { isAccountSwitch: false, base: { activeBookId: 1, selectedLessons: [5] }, isPractising: true }), settled, 'chosen here since: this device wins');
  assert.deepEqual(knownAfterPull(theirs, here, { isAccountSwitch: true, base: mine, isPractising: true }), settled);
  assert.deepEqual(knownAfterPull({}, here, { isAccountSwitch: false, isPractising: true }), {});
});

test('while a choice waits it is what gets saved, until the learner chooses again here', () => {
  assert.deepEqual(lessonChoiceToSave(here, waiting), theirs);
  assert.deepEqual(knownAfterSave(theirs, waiting), {}, 'still waiting after a save');
  const chosen = { activeBookId: 1, selectedLessonParts: { '1:4': [1] } };
  assert.deepEqual(lessonChoiceToSave(chosen, waiting), { activeBookId: 1, selectedLessons: [4] });
  assert.deepEqual(knownAfterSave({ activeBookId: 1, selectedLessons: [4] }, waiting), { lessonChoice: { activeBookId: 1, selectedLessons: [4] }, waitingLessonChoice: undefined });
  assert.deepEqual(releaseWaitingChoice(chosen, waiting), { patch: {}, known: { waitingLessonChoice: undefined } });
  assert.equal(releaseWaitingChoice(here, { lessonChoice: mine }), null);
  assert.deepEqual(releaseWaitingChoice(here, waiting)?.patch, { selectedLessonParts: { '1:9': [1] } });
});

test('a malformed stored choice is no choice', () => {
  for (const value of [null, undefined, 'x', { activeBookId: '1', selectedLessons: [1] }, { activeBookId: 1, selectedLessons: ['1'] }, { activeBookId: 1 }]) assert.equal(lessonChoiceOf(value), undefined);
});
