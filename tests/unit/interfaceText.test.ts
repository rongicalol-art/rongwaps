import assert from 'node:assert/strict';
import test from 'node:test';
import { inLearnerLanguage } from '../../src/lib/interface/inLearnerLanguage';
import { interfaceKey, interfaceLocale, say, sayAll, setInterfaceTable, weekdayLetters } from '../../src/utils/interfaceText';

const table = {
  Start: 'Mulai', words: 'kata', Vocabulary: 'Kosakata', Quiz: 'Kuis', Noun: 'Kata benda', 'Measure word': 'Kata satuan', Normal: 'Biasa',
  '# words': '# kata', '# of # words': '# dari # kata', 'Book #': 'Buku #', 'Lesson #': 'Pelajaran #',
  'Seen # of # on #': 'Pada #3 terlihat #2 dari #1',
  'Hear 字 in 字': 'Dengar 字 dalam 字', 'Report *?': 'Laporkan *?', '* done': '* selesai', 'No match for “*”': 'Tidak ada hasil untuk “*”',
  'Remove *': 'Hapus *', 'Remove * from saved words': 'Keluarkan * dari kata tersimpan',
  'What does it <a>?': 'Apa <a>?', 'You agree to <a> and <b>.': 'Menyetujui <b> dan <a>.', "Didn't load": 'Gagal dimuat', 'Speech speed': 'Kecepatan',
};
const inIndonesian = (run: () => void) => () => { setInterfaceTable(table, 'id'); try { run(); } finally { setInterfaceTable(null); } };

test('without a table everything stays as written', () => {
  assert.equal(say('Start'), 'Start');
  const children = [3, ' words'];
  assert.equal(sayAll(children), children);
  assert.equal(interfaceLocale('en-GB'), 'en-GB');
});

test('numbers and Chinese are places in the key, and come back in the translation', inIndonesian(() => {
  assert.deepEqual(interfaceKey('Hear 學 in 學校 at  10:30'), { key: 'Hear 字 in 字 at #', values: ['學', '學校', '10:30'] });
  assert.equal(say('3 of 1,200 words'), '3 dari 1,200 kata');
  assert.equal(say('Hear 學 in 學校'), 'Dengar 學 dalam 學校');
  assert.equal(say('Seen 1 of 2 on 3'), 'Pada 3 terlihat 2 dari 1');
  assert.equal(say(' Start '), ' Mulai ');
  assert.equal(say('Didn’t load'), 'Gagal dimuat');
  assert.equal(interfaceLocale(), 'id');
}));

test('a name keeps its spelling, an interface word inside a sentence does not', inIndonesian(() => {
  assert.equal(say('Report Ana Quiz?'), 'Laporkan Ana Quiz?');
  assert.equal(say('Vocabulary done'), 'Kosakata selesai');
  assert.equal(say('No match for “Quiz”'), 'Tidak ada hasil untuk “Quiz”');
  assert.equal(say('Remove 朋友 from saved words'), 'Keluarkan 朋友 dari kata tersimpan');
}));

test('joined labels are looked up one by one, sentences are not', inIndonesian(() => {
  assert.equal(say('Book 2 · Lesson 3 · Quiz'), 'Buku 2 · Pelajaran 3 · Kuis');
  assert.equal(say('Noun / Measure word'), 'Kata benda / Kata satuan');
  assert.equal(say('Speech speed: Normal'), 'Kecepatan: Biasa');
  assert.equal(say('Start, he said'), 'Start, he said');
}));

test('a translation handed on to the next component is not translated again', inIndonesian(() => {
  assert.equal(say(say('Start')), 'Mulai');
}));

test('text around elements is one sentence, and every child keeps its place', inIndonesian(() => {
  const mark = { type: 'b' };
  assert.deepEqual(sayAll([3, ' words']), ['3 kata', '']);
  assert.deepEqual(sayAll(['What does it ', mark, '?']), ['Apa ', mark, '?']);
  assert.deepEqual(sayAll([false, mark, 'Start']), [false, mark, 'Mulai']);
  const other = { type: 'i' };
  assert.deepEqual(sayAll(['You agree to ', mark, ' and ', other, '.']), ['Menyetujui ', other, ' dan ', mark, '.']);
}));

test('an element shows its text and labels in the learner’s language, but not what a person wrote', inIndonesian(() => {
  const button = { children: 'Start', 'aria-label': 'Report Ana?', className: 'Quiz' };
  assert.deepEqual(inLearnerLanguage('button', button), { children: 'Mulai', 'aria-label': 'Laporkan Ana?', className: 'Quiz' });
  assert.deepEqual(inLearnerLanguage(function Card() {}, { title: 'Quiz' }), { title: 'Quiz' });
  const line = { translate: 'no', children: 'Start' };
  assert.equal(inLearnerLanguage('span', line), line);
}));

test('one English text can have a second translation where it means something else', () => {
  setInterfaceTable({ 'Got it': 'Mengerti', 'Got it (card)': 'Ingat' }, 'id');
  assert.equal(say('Got it'), 'Mengerti');
  assert.equal(say('Got it', 'card'), 'Ingat');
  assert.equal(say('Got it', 'somewhere else'), 'Mengerti');
  setInterfaceTable(null);
  assert.equal(say('Got it', 'card'), 'Got it');
});

test('the week starts on Monday and is written as the language writes it', () => {
  setInterfaceTable({ Learn: 'Học' }, 'vi');
  assert.deepEqual(weekdayLetters(), ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);
  setInterfaceTable(null);
  assert.equal(weekdayLetters().join(''), 'MTWTFSS');
});
