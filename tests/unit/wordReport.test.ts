import test from 'node:test';
import assert from 'node:assert/strict';
import { wordReportMessage, wordReportReasons } from '../../src/app/components/wordReport';
import { isReportableCard } from '../../src/utils/vocabulary/activityDataDerivations';
import type { WordReportTarget } from '../../src/store/slices/uiSlice';

const card = { id: 'B1L03-1-12', bookId: 1, lessonId: 3, partId: 1003001, front: '老師', pinyin: 'lao3shi1', back: 'teacher' };

test('flashcard reports offer the example reason; quiz reports lead with "My answer should count" only after a miss', () => {
  assert.deepEqual(wordReportReasons({ card, where: 'flashcards' }),
    ['Wrong meaning', 'Wrong pinyin or tone', 'Audio sounds wrong', 'Confusing example', 'Something else']);
  assert.equal(wordReportReasons({ card, where: 'quiz', correct: false })[0], 'My answer should count');
  assert.ok(!wordReportReasons({ card, where: 'quiz', correct: true }).includes('My answer should count'));
});

test('the report names the word, where it was seen and what the learner answered', () => {
  const target: WordReportTarget = { card, where: 'quiz', question: 'Select the character', correct: false, given: '先生 (Mr.)' };
  const message = wordReportMessage(target, 'My answer should count', '  both fit  ');
  assert.equal(message, [
    'Word report: My answer should count',
    '老師 lǎoshī · teacher',
    'Book 1 · lesson 3 · part 1003001 · card B1L03-1-12',
    'Seen in: quiz · Select the character · answered wrong',
    'Learner\'s answer: 先生 (Mr.)',
    '',
    'both fit',
  ].join('\n'));
  assert.match(wordReportMessage({ card, where: 'flashcards' }, 'Wrong meaning', ''), /Seen in: flashcards\n\n\(no comment\)$/);
  assert.ok(wordReportMessage({ card, where: 'flashcards' }, 'Something else', 'x'.repeat(3000)).length <= 2000);
});

test('a learner\'s own custom card cannot be reported', () => {
  assert.equal(isReportableCard({ id: 'custom-1234' }), false);
  assert.equal(isReportableCard({ id: 'B1L03-1-12' }), true);
});
