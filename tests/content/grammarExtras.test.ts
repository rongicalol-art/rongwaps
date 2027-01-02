import assert from 'node:assert/strict';
import test from 'node:test';
import type { FixItem, InteractiveGrammarPart, ReadingRecord, SlotBuildItem } from '../../src/types/models';
import { plainText, waysToFix } from '../../src/utils/grammar/correctedSentence';
import { readJson } from '../acceptance_helpers';

/** What Book 2 has beyond the printed page: a common mistake and two own items per point, three questions per reading. */
const pages = readJson<{ items: InteractiveGrammarPart[] }>('public/data/grammar/book-2.json').items.flatMap((part) => part.grammarPages);
const readings = readJson<{ items: ReadingRecord[] }>('public/data/readings/book-2.json').items;
const han = (text: string) => [...text].filter((char) => /\p{Script=Han}/u.test(char)).join('');
const itemsOf = (page: (typeof pages)[number]) => page.practice?.items ?? [];
const fixOf = (page: (typeof pages)[number]) => itemsOf(page).filter((item): item is FixItem => item.kind === 'fix');
const listenOf = (page: (typeof pages)[number]) => itemsOf(page).filter((item): item is SlotBuildItem => item.kind === 'slot-build' && Boolean(item.listen));

test('every Book 2 point shows a common mistake and has one mistake to fix', () => {
  assert.ok(pages.length > 100);
  assert.deepEqual(pages.filter((page) => !page.mistake || fixOf(page).length !== 1 || listenOf(page).length > 1).map((page) => page.id), []);
});

test('a sentence is met once: the mistake, the one to fix and the one to hear are not the book exercise again', () => {
  const repeated = pages.flatMap((page) => {
    const book = itemsOf(page).flatMap((item) => (item.source !== 'own' && 'result' in item && item.result ? [han(item.result.traditional)] : []));
    const own = [...(page.mistake ? [han(plainText(page.mistake.right))] : []), ...[...fixOf(page), ...listenOf(page)].map((item) => han(item.result.traditional))];
    const all = [...new Set(book), ...own];
    return all.filter((sentence, index) => all.indexOf(sentence) !== index).map((sentence) => `${page.id} ${sentence}`);
  });
  assert.deepEqual(repeated, []);
});

test('only neighbours can stand in for the misplaced word', () => {
  const far = pages.flatMap((page) => fixOf(page).flatMap((item) => waysToFix(item).slice(1)
    .filter((way) => Math.abs(way.wrongAt! - item.wrongAt!) > 1).map((way) => `${item.id} ${way.wrong[way.wrongAt!].traditional}`)));
  assert.deepEqual(far, []);
});

test('every reading of Book 2 has three questions, each with its proof in the text', () => {
  assert.deepEqual(readings.filter((reading) => reading.questions?.length !== 3).map((reading) => reading.id), []);
  const asked = readings.flatMap((reading) => reading.questions!.map((question) => question.traditional));
  assert.equal(new Set(asked).size, asked.length);
});

/**
 * A clip is a stretch of the book's own recording. The alignment times every character of the dialogues and texts,
 * and the word pages have their own index, so each clip can be proven to say its sentence and nothing else.
 */
interface Clip { file: string; start: number; end: number }
interface AlignedChar { charStart: number; charEnd: number; start: number }
const alignment = Object.values(readJson<Record<string, { audioFile: string; lines: Array<{ text: string; chars?: AlignedChar[] }> }>>('content/dialogueAlignment-book2.json'));
const wordPages = Object.values(readJson<{ examples: Record<string, { traditional: string; audio: Clip | null }> }>('content/audio/vocabulary_example_audio.json').examples);
/** A character's start is an estimate; the last word also needs time to sound. */
const LAST_WORD_SECONDS = 0.1;

function heard(clip: Clip): string[] {
  const track = alignment.find((reading) => reading.audioFile === clip.file);
  if (!track) return wordPages.filter(({ audio }) => audio && audio.file === clip.file && audio.start === clip.start && audio.end === clip.end).map((example) => han(example.traditional));
  const spoken = track.lines.flatMap((line) => (line.chars ?? []).filter((char) => char.start >= clip.start - 0.01 && char.start < clip.end)
    .map((char) => ({ text: line.text.slice(char.charStart, char.charEnd), start: char.start })));
  return spoken.length && clip.end - spoken[spoken.length - 1].start >= LAST_WORD_SECONDS ? [han(spoken.map((char) => char.text).join(''))] : [];
}

test('every clip says exactly its sentence', () => {
  const isClip = (audio?: Partial<Clip>): audio is Clip => audio?.start !== undefined && audio.end !== undefined;
  const clips = [
    ...pages.flatMap((page) => listenOf(page).map((item) => ({ id: item.id, text: item.result.traditional, clip: item.listen!.clip }))),
    ...pages.flatMap((page) => fixOf(page).filter((item) => item.result.audio?.voice === 'book').map((item) => ({ id: item.id, text: item.result.traditional, clip: item.result.audio }))),
    ...readings.flatMap((reading) => reading.questions!.map(({ proof }, index) => ({ id: `${reading.id} question ${index + 1}`, text: proof.traditional, clip: proof.audio }))),
  ];
  assert.ok(clips.length > 200);
  const wrong = clips.flatMap(({ id, text, clip }) => {
    if (!isClip(clip)) return [`${id}: no clip`];
    const said = heard(clip);
    return said.includes(han(text)) ? [] : [`${id}: "${text}" is not what the clip says (${said.join(' / ')})`];
  });
  assert.deepEqual(wrong, []);
});
