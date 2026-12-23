import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { SURVEY_QUESTIONS, newSurveyDraft, pickSurveyOption, readSurveyDraft, surveyAnswered, surveyPayload, surveySteps } from '../../shared/learnerSurvey';
import { SURVEY_LATER_MS, surveyMayAsk } from '../../src/utils/survey/surveyRecord';
// @ts-expect-error plain JS report scripts
import { surveyReport } from '../../scripts/release/surveyReport.mjs';
// @ts-expect-error plain JS report scripts
import { bookReport } from '../../scripts/release/bookReport.mjs';

const question = (id: string) => SURVEY_QUESTIONS.find((q) => q.id === id)!;

test('every question and option has an id the database accepts, and a picture', () => {
  const id = /^[a-z0-9-]{1,40}$/;
  assert.equal(new Set(SURVEY_QUESTIONS.map((q) => q.id)).size, SURVEY_QUESTIONS.length);
  for (const q of SURVEY_QUESTIONS) {
    assert.match(q.id, id);
    assert.equal(new Set(q.options.map((o) => o.id)).size, q.options.length);
    for (const o of q.options) {
      assert.match(o.id, id);
      assert.ok(['survey', 'flat'].some((folder) => existsSync(`src/assets/icons/${folder}/${o.icon}.svg`)), `${o.icon}.svg`);
    }
  }
});

test('an answer that grades the app or its price is never drawn gray', () => {
  for (const id of ['useful', 'price', 'next-book']) assert.ok(question(id).options.every((o) => !o.quiet), id);
  assert.ok(!question('ready').options.find((o) => o.id === 'less')?.quiet);
  assert.ok(!question('easier').options.find((o) => o.id === 'nothing')?.quiet);
  assert.deepEqual(SURVEY_QUESTIONS.filter((q) => q.known).map((q) => q.id), ['book'], 'only a fact is picked ahead');
});

test('picking: one answer replaces, several stop at the limit, "Nothing" stands alone', () => {
  assert.deepEqual(pickSurveyOption(question('useful'), ['very'], 'not'), ['not']);
  const hardest = question('hardest');
  assert.deepEqual(pickSurveyOption(hardest, ['words'], 'grammar'), ['words', 'grammar']);
  assert.deepEqual(pickSurveyOption(hardest, ['words', 'grammar'], 'speaking'), ['words', 'grammar']);
  assert.deepEqual(pickSurveyOption(hardest, ['words', 'grammar'], 'words'), ['grammar']);
  assert.deepEqual(pickSurveyOption(hardest, ['words', 'grammar'], 'nothing'), ['nothing']);
  assert.deepEqual(pickSurveyOption(hardest, ['nothing'], 'words'), ['words']);
});

test('the permission question comes only with written words, and travels apart from the answers', () => {
  const draft = newSurveyDraft(2);
  assert.deepEqual(draft.answers, { book: ['book-2'] });
  assert.ok(!surveySteps(draft).some((q) => q.id === 'quote'));
  assert.equal(surveyPayload({ ...draft, answers: { ...draft.answers, quote: ['yes'] } }).mayQuote, null);
  const wrote = { ...draft, notes: { missing: '  More pictures  ', easier: '   ' }, answers: { ...draft.answers, quote: ['yes'] } };
  assert.equal(surveySteps(wrote).at(-1)?.id, 'quote');
  assert.ok(surveyAnswered(wrote, question('missing')), 'own words are an answer');
  assert.ok(!surveyAnswered(wrote, question('easier')));
  assert.deepEqual(surveyPayload(wrote), { answers: { book: ['book-2'] }, notes: { missing: 'More pictures' }, mayQuote: true });
  assert.equal(surveyPayload({ ...wrote, answers: { quote: ['no'] } }).mayQuote, false);
});

test('a saved draft comes back only while it still fits the questions', () => {
  const draft = { ...newSurveyDraft(1), at: 'useful' };
  assert.deepEqual(readSurveyDraft(JSON.parse(JSON.stringify(draft))), draft);
  assert.equal(readSurveyDraft({ ...draft, at: 'gone' }), null);
  assert.equal(readSurveyDraft({ ...draft, answers: { book: ['book-9'] } }), null);
  assert.equal(readSurveyDraft({ ...draft, notes: { missing: 4 } }), null);
  assert.equal(readSurveyDraft('x'), null);
});

test('"Later today" waits three hours, and a finished survey is never asked again', () => {
  assert.ok(surveyMayAsk({}, 1e12));
  assert.ok(!surveyMayAsk({ later: 1e12 }, 1e12 + SURVEY_LATER_MS - 1));
  assert.ok(surveyMayAsk({ later: 1e12 }, 1e12 + SURVEY_LATER_MS));
  assert.ok(!surveyMayAsk({ done: true }, 1e12));
});

test('the owner report counts people, splits by book and keeps private words apart', () => {
  const page: string = surveyReport([{
    survey: 'book-2026', open: true, answered: 40, weeks: {}, asked: { useful: 40 }, picks: [{ q: 'useful', o: 'very', n: 30 }, { q: 'useful', o: 'not', n: 10 }],
    books: { 'book-1': 20 }, by_book: [{ book: 'book-1', q: 'useful', o: 'very', n: 5 }],
    words: [{ q: 'missing', text: 'More\n# pictures', may_quote: true }, { q: 'easier', text: 'Secret', may_quote: false }],
  }], { id: 'book-2026', questions: SURVEY_QUESTIONS });
  assert.match(page, /\*\*40 people answered/);
  assert.match(page, /\| Very useful \| 30 \| 75% \| 25% \|/);
  assert.match(page, /\| A little useful \| 0 \| 0% \| 0% \|/, 'an answer nobody picked still shows');
  assert.match(page, /may show[^#]*“More # pictures”[^“]*private[^“]*“Secret”/s);
  assert.match(surveyReport([], { id: 'x', questions: [] }), /isn’t on this database yet/);
});

test('the book report reads an empty database without failing', () => {
  assert.match(bookReport({ today: '2026-12-23', learners: 0 }), /\*\*0 learners\*\*/);
});
