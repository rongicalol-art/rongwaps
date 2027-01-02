import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

import { READY_CHECK, READY_CHECK_PASS, START_HERE_CHAPTERS, START_HERE_LESSONS } from '../../src/screens/start-here/data';
import { fullCard, splitSyllables } from '../../src/screens/start-here/data/card';
import { MOUTH_SOUNDS } from '../../src/screens/start-here/mouth/mouthSounds';
import type { Clip, RoundItem, StageCard, Step } from '../../src/screens/start-here/data/types';
import { WORDS } from '../../src/screens/start-here/data/words';
import { interfaceKey } from '../../src/utils/interfaceText';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const audioManifest = read('public/data/pronunciation-audio/manifest.json');
const recordings: Record<string, string> = read(`public${audioManifest.path}`).items;
/** Recordings of the pack that say another sound than their name (measured; `useClips.ts` leaves them out). */
const wrongRecordings = [...readFileSync('src/screens/start-here/useClips.ts', 'utf8').match(/WRONG_RECORDINGS[^[]*\[([^\]]+)\]/)![1].matchAll(/'([^']+)'/g)].map(([, key]) => key);

const steps: Array<{ where: string; step: Step }> = [
  ...START_HERE_LESSONS.flatMap((lesson) => lesson.steps.map((step, index) => ({ where: `lesson ${lesson.id}, step ${index + 1}`, step }))),
  { where: 'ready check', step: READY_CHECK },
];
/** An answer in pinyin or a list of initials: the same in every language. */
const isPinyin = (text: string) => !text || !/^(?:[A-Z]|is$|he$|we$|they$|you$|person$|teacher$|student$)/.test(text);
const cardsOf = (step: Step): StageCard[] => (step.k === 'show' ? step.cards : step.k === 'round' ? step.items : step.k === 'build' ? [step] : step.k === 'read' ? step.words.map((word) => ({ word })) : []);
const rounds = steps.flatMap(({ where, step }) => (step.k === 'round' ? step.items.map((item) => ({ where, item, choices: item.choices ?? step.choices ?? [], ask: item.ask ?? step.ask })) : []));
const lines = steps.flatMap(({ where, step }) => [
  ...('beats' in step ? step.beats.map(({ say }) => say) : 'say' in step ? [step.say] : []),
  ...(step.k === 'round' ? [step.ask, ...step.items.flatMap((item) => [item.ask, item.because])] : []),
].filter((line): line is string => Boolean(line)).map((line) => ({ where, line })));

test('twelve lessons in three chapters, in order', () => {
  assert.deepEqual(START_HERE_LESSONS.map(({ id }) => id), Array.from({ length: 12 }, (_, index) => index + 1));
  assert.deepEqual([...new Set(START_HERE_LESSONS.map(({ chapter }) => chapter))], START_HERE_CHAPTERS.map(({ id }) => id));
  const learn = readFileSync('src/screens/curriculum/CurriculumLibrary.tsx', 'utf8');
  assert.match(learn, new RegExp(`START_HERE_LESSON_COUNT = ${START_HERE_LESSONS.length};`));
});

test('words, readings and recordings are the textbook’s own', () => {
  const cards = new Map<string, { traditional: string; pinyin: string; audio: string }>();
  const collect = (node: unknown): void => {
    if (Array.isArray(node)) node.forEach(collect);
    else if (node && typeof node === 'object') {
      const card = node as { id?: string; audio?: string; traditional: string; pinyin: string };
      if (typeof card.id === 'string' && /^B\dL\d\d-\d-\d\d$/.test(card.id) && typeof card.audio === 'string') cards.set(card.id, card as never);
      else Object.values(node).forEach(collect);
    }
  };
  for (const file of readdirSync('public/data/vocabulary').filter((name) => /^book-[12]\.json$/.test(name))) collect(read(`public/data/vocabulary/${file}`));
  for (const [key, word] of Object.entries(WORDS)) {
    const card = cards.get(word.id);
    assert.ok(card, `${key}: no card ${word.id}`);
    assert.ok(card.traditional.split('/').includes(word.hanzi), `${key}: ${word.hanzi} is not ${card.traditional}`);
    assert.ok(card.pinyin.split('/').includes(word.pinyin), `${key}: ${word.pinyin} is not ${card.pinyin}`);
    assert.equal(word.audio, card.audio, key);
  }
});

test('the thirteen introduction words are all taught on the stage', () => {
  const shown = new Set(START_HERE_LESSONS.flatMap(({ steps: all }) => all.flatMap((step) => (step.k === 'show' ? step.cards.map(({ word }) => word) : []))));
  for (const [key, word] of Object.entries(WORDS)) if (word.id.startsWith('B1L00-')) assert.ok(shown.has(key), `${word.hanzi} is never shown`);
});

test('every recording exists and says what its name says', () => {
  const check = (clip: Clip, where: string) => {
    if (typeof clip !== 'string') { assert.ok(clip.end > clip.start, where); return; }
    if (clip in WORDS) return;
    assert.ok(clip in recordings, `${where}: no recording ${clip}`);
    assert.ok(!wrongRecordings.includes(clip), `${where}: ${clip} says another sound`);
  };
  for (const { where, step } of steps) {
    for (const card of cardsOf(step)) {
      assert.ok(!card.word || card.word in WORDS, `${where}: no word ${card.word}`);
      if (!card.sound) assert.ok(fullCard(card).clips.length > 0, `${where}: ${card.pinyin} is silent`);
      fullCard(card).clips.forEach((clip) => check(clip, where));
    }
    if (step.k === 'round') step.items.forEach((item: RoundItem) => item.versions?.forEach((clip) => check(clip, where)));
    if (step.k === 'show') step.cards.forEach(({ sound }) => { if (sound) check(MOUTH_SOUNDS[sound].au, `${where}, ${sound}`); });
    if (step.k === 'spelling') step.rows.forEach(({ word }) => check(word, where));
  }
});

test('the learner does something after at most three lines of explaining', () => {
  for (const { id, title, steps: all } of START_HERE_LESSONS) {
    let told = 0;
    for (const step of all) {
      told = 'beats' in step ? told + step.beats.length : 0;
      assert.ok(told <= 3 || step === all.at(-1), `lesson ${id}, ${title}: ${told} lines in a row`);
    }
  }
});

test('a question has one right answer, and choices that differ', () => {
  for (const { where, item, choices, ask } of rounds) {
    const faces = choices.map((choice) => JSON.stringify(choice));
    assert.ok(choices.length >= 2 && choices[item.answer], `${where}: ${ask}`);
    assert.equal(new Set(faces).size, faces.length, `${where}: two choices look the same`);
    if (item.versions) assert.equal(item.versions.length, choices.length, `${where}: a version for every choice`);
    // The version of the right answer is the syllable asked for, with the same tone.
    if (item.versions && typeof item.play === 'string') assert.equal(item.versions[item.answer], item.play, where);
  }
  assert.ok(READY_CHECK_PASS < READY_CHECK.items.length);
  for (const { lesson } of READY_CHECK.items) assert.ok(START_HERE_LESSONS.some(({ id }) => id === lesson));
});

test('the right answer is not always in the same place', () => {
  for (const { where, step } of steps) {
    if (step.k !== 'round' || step.items.length < 4) continue;
    assert.ok(new Set(step.items.map(({ answer }) => answer)).size > 1, where);
  }
});

test('what can be built is among the pieces offered', () => {
  for (const { where, step } of steps) {
    if (step.k !== 'build') continue;
    const { syllable, sentence } = step;
    if (syllable) assert.ok(syllable.ini.includes(syllable.pieces.ini) && syllable.fin.includes(syllable.pieces.fin) && syllable.tone.includes(syllable.pieces.tone), where);
    if (sentence) [...sentence.words, ...sentence.extra].forEach((word) => assert.ok(word in WORDS, `${where}: ${word}`));
    assert.ok(Boolean(syllable) !== Boolean(sentence), where);
  }
});

test('a tune has one line for every beat, drawn while that beat is said', () => {
  for (const { where, step } of steps) {
    for (const card of cardsOf(step)) {
      if (!card.tunes) continue;
      assert.equal(splitSyllables(fullCard(card).pinyin).length, card.tunes.length, `${where}: ${fullCard(card).pinyin}`);
      if (!card.beats) continue;
      assert.equal(card.beats.length, card.tunes.length, where);
      card.beats.flat().reduce((before, now) => { assert.ok(now > before, where); return now; }, -1);
    }
  }
});

test('the teacher’s lines fit her bubble: two lines on a phone', () => {
  for (const { where, line } of lines) {
    assert.ok(line.replaceAll('_', '').length <= 64, `${where}: ${line}`);
    assert.equal((line.match(/_/g) ?? []).length % 2, 0, `${where}: ${line}`);
  }
});

test('every line, question, answer and meaning is in Indonesian and Vietnamese', () => {
  const marks = (text: string) => (text.match(/_/g) ?? []).length;
  const answers = rounds.flatMap(({ where, choices }) => choices.map(({ label }) => ({ where, line: label ?? '' }))).filter(({ line }) => !isPinyin(line));
  const meanings = steps.flatMap(({ where, step }) => cardsOf(step).map((card) => ({ where, line: fullCard(card).meaning }))).filter(({ line }) => line);
  const titles = [...START_HERE_LESSONS, ...START_HERE_CHAPTERS].map(({ title }) => ({ where: 'path', line: title }));
  for (const language of ['id', 'vi']) {
    const table: Record<string, string> = read(`src/data/interface/${language}.json`);
    const missing = [...lines, ...answers, ...meanings, ...titles].filter(({ line }) => !(interfaceKey(line).key in table));
    assert.deepEqual([...new Set(missing.map(({ where, line }) => `${where}: ${line}`))], [], `Add these to src/data/interface/${language}.json`);
    for (const { where, line } of lines) assert.equal(marks(table[interfaceKey(line).key]), marks(line), `${language}, ${where}: ${line}`);
    // Two answers of one question never read the same.
    for (const { where, choices, ask } of rounds) {
      const shown = choices.map(({ label, ...face }) => JSON.stringify([label && (table[interfaceKey(label).key] ?? label), face]));
      assert.equal(new Set(shown).size, shown.length, `${language}, ${where}: ${ask}`);
    }
  }
});

test('pinyin splits into its beats', () => {
  assert.deepEqual(splitSyllables('xièxie'), ['xiè', 'xie']);
  assert.deepEqual(splitSyllables('Zhōngguó'), ['Zhōng', 'guó']);
  assert.deepEqual(splitSyllables('bú kèqì'), ['bú', 'kè', 'qì']);
  assert.deepEqual(splitSyllables('kě\'ài'), ['kě', 'ài']);
  assert.deepEqual(splitSyllables('zǎo\'ān'), ['zǎo', 'ān']);
});
