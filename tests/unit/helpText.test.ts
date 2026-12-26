import assert from 'node:assert/strict';
import test from 'node:test';
import { languageToOffer, TEST_FIELDS, textKey, translateContent, type HelpSource } from '../../src/utils/helpText';
import { createOtherWordFinder } from '../../src/utils/vocabulary/otherWords';
import { prepareVocabulary } from '../../src/utils/vocabulary/vocabularyMapping';
import { getSmartScore } from '../../src/utils/vocabulary/vocabularySearchScoring';

const TEXT: Record<string, string> = { 'Come in!': 'Silakan masuk!', Reading: 'Bacaan', 'At home': 'Di rumah', Subject: 'Subjek', 'Put it last.': 'Letakkan di akhir.' };
const help: HelpSource = { word: (id) => (id === 'B2L01-1-01' ? 'bangun tidur' : undefined), text: (english) => TEXT[english] };

interface Word { meaning: string; simple?: string; traditional: string; pinyin?: string }
interface Reading { title: string; titleEnglish: string; paragraphs: Array<{ english: string; traditional: string }> }
interface Grammar { summary: string[]; patternColumns: string[]; examples: Array<{ text: { english: string } }>; repairs: Array<{ placed: string[]; note: string }> }

test('meanings, sentences, titles and notes take the learner’s language; Chinese, pinyin and ids stay', () => {
  const pack = {
    items: [
      { id: 'B2L01-1-01', traditional: '起來', pinyin: 'qǐlái', meaning: 'to wake up', simple: 'to get up' },
      { id: 'B2L01-1-02', traditional: '背', meaning: 'back', simple: 'back of the body' },
      { id: 'r1', title: '短文 · 家 · At home', titleEnglish: 'Reading · At home', paragraphs: [{ speaker: '太太', traditional: '請進！', english: 'Come in!' }] },
      { id: 'g1', summary: ['Put it last.', 'Untranslated.'], patternColumns: ['Subject', '最好'], examples: [{ text: { traditional: '請進！', english: 'Come in!' } }], repairs: [{ placed: ['Subject'], note: 'Put it last.' }] },
    ],
  };
  translateContent(pack, help);
  const [word, other, reading, grammar] = pack.items as unknown as [Word, Word, Reading, Grammar];
  assert.deepEqual([word.meaning, word.simple, word.traditional, word.pinyin], ['bangun tidur', undefined, '起來', 'qǐlái']);
  assert.deepEqual([other.meaning, other.simple], ['back', 'back of the body']);
  assert.deepEqual([reading.title, reading.titleEnglish, reading.paragraphs[0].english, reading.paragraphs[0].traditional], ['短文 · 家 · Di rumah', 'Bacaan · Di rumah', 'Silakan masuk!', '請進！']);
  assert.deepEqual([grammar.summary, grammar.patternColumns, grammar.examples[0].text.english], [['Letakkan di akhir.', 'Untranslated.'], ['Subjek', '最好'], 'Silakan masuk!']);
  // A repair is matched by its tile, which is no text to translate.
  assert.deepEqual(grammar.repairs[0], { placed: ['Subject'], note: 'Letakkan di akhir.' });
});

test('a page’s long explanation and the reasons after a test are translated; a test’s lines and unseen parts are not', () => {
  const page = {
    id: 'p1', explanation: 'Put it last.', explanationEnglish: 'Come in!', subsections: [{ id: 's1', explanation: 'Put it last.' }], questions: [{ hint: 'Put it last.' }],
    examples: [{ text: { words: [{ id: 'w1', traditional: '請', pinyin: 'qǐng', meaning: 'please' }] } }],
  };
  translateContent(page, help);
  assert.deepEqual([page.explanationEnglish, page.explanation], ['Silakan masuk!', 'Put it last.'], 'only the explanation the page shows');
  assert.equal(page.subsections[0].explanation, 'Letakkan di akhir.');
  assert.equal(page.questions[0].hint, 'Put it last.');
  // Without its English a word inside a sentence is looked up, and the lookup speaks the learner's language.
  assert.equal(page.examples[0].text.words[0].meaning, '');
  const cells = [{ id: 'c1', traditional: 'at home', simplified: 'at home', meaning: '' }, { id: 'c2', traditional: '家', simplified: '家', meaning: '' }];
  translateContent(cells, { word: () => undefined, text: (english) => (english === 'at home' ? 'di rumah' : undefined) });
  assert.deepEqual(cells.map((cell) => [cell.traditional, cell.simplified]), [['di rumah', 'di rumah'], ['家', '家']], 'a table cell in English');
  const item = { lines: [{ english: 'Come in!' }], questions: [{ why: 'Put it last.', focus: { zh: '家', en: 'At home' } }] };
  translateContent(item, help, TEST_FIELDS);
  assert.deepEqual(item, { lines: [{ english: 'Come in!' }], questions: [{ why: 'Letakkan di akhir.', focus: { zh: '家', en: 'Di rumah' } }] });
});

test('the sentences a word card keeps as JSON text are translated too', () => {
  const card = { id: 'x', examples: JSON.stringify([{ chinese: '請進！', english: 'Come in!' }]) };
  translateContent(card, help);
  assert.deepEqual(card.examples, [{ chinese: '請進！', english: 'Silakan masuk!' }] as unknown);
});

test('a translated word keeps its English: search finds it by both, and words are told apart by it', () => {
  const rows = [
    { id: 'B2L01-1-01', traditional: '盤', meaning: 'plate of', simple: 'plate' },
    { id: 'B2L01-1-02', traditional: '盤子', meaning: 'plate' },
    { id: 'B2L01-1-03', traditional: '鍵盤', meaning: 'keyboard' },
  ];
  const words: Record<string, string> = { 'B2L01-1-01': 'piring (kata satuan)', 'B2L01-1-02': 'pinggan', 'B2L01-1-03': 'papan tombol' };
  translateContent(rows, { word: (id) => words[id], text: () => undefined });
  const cards = prepareVocabulary(rows);
  assert.deepEqual([cards[0].back, cards[0].simple, cards[0].authored], ['piring (kata satuan)', undefined, { back: 'plate of', simple: 'plate' }]);
  for (const query of ['keyboard', 'papan tombol']) {
    assert.deepEqual(cards.filter((card) => getSmartScore(card, query, query, query) > 0).map(({ front }) => front), ['鍵盤']);
  }
  assert.deepEqual(createOtherWordFinder(cards)(['盤'], 'plate of'), ['鍵盤']);
});

test('a text keeps its key, and near twins have different ones', () => {
  assert.equal(textKey('Come in!'), textKey('Come in!'));
  assert.equal(new Set(['Come in!', 'Come in.', 'come in!', 'Come in! '].map(textKey)).size, 4);
});

test('a phone set to Indonesian or Vietnamese is asked once; a choice already made is respected', () => {
  assert.equal(languageToOffer(null, ['id-ID', 'en-US']), 'id');
  assert.equal(languageToOffer(null, ['zh-TW', 'vi']), 'vi');
  assert.equal(languageToOffer(null, ['en-US', 'zh-TW']), null);
  assert.equal(languageToOffer('en', ['id-ID']), null);
});
