import type { CorrectedSentence, SentenceEntry } from '../../types/models';

/**
 * A sentence shown wrong and put right (`CorrectedSentence`): the "Watch out" panel plays the change by itself, a
 * `fix` exercise lets the learner make it. Pure, so both draw the same words with the same identities.
 */

const OPENING = /^[「『（]+$/;
const MARK = /^[，。？！、：；…」』）「『（]+$/;
export const isMark = (text: SentenceEntry) => MARK.test(text.traditional);

/** What happens to the marked word: it moves, another word takes its place, it leaves, or a missing word comes in. */
export type Correction = 'move' | 'swap' | 'out' | 'in';
export function correctionOf({ wrong, right, wrongAt, rightAt }: CorrectedSentence): Correction {
  if (wrongAt === undefined) return 'in';
  if (rightAt === undefined) return 'out';
  return wrong[wrongAt].traditional === right[rightAt].traditional ? 'move' : 'swap';
}

export interface SentenceMark {
  key: string;
  text: SentenceEntry;
}

/** One word with the marks that hug it, so neither can wrap to a line of its own. */
export interface SentenceUnit {
  /** The same in both versions of the sentence for every word that stays, the moved one included. */
  key: string;
  word: SentenceEntry;
  /** The word the correction is about. */
  changed: boolean;
  /** Index of the word in its version of the sentence. */
  at: number;
  before: SentenceMark[];
  after: SentenceMark[];
}

/** Place of an entry among the words of the wrong sentence, marks not counted: the identity a word keeps while it travels. */
const wordNumber = (wrong: SentenceEntry[], at: number) => wrong.slice(0, at).filter((text) => !isMark(text)).length;

/** Key of the word that is put right: one word that moves, or the one that leaves and the one that comes. */
export const changedKey = (sentence: CorrectedSentence, side: 'wrong' | 'right') =>
  (side === 'wrong' || correctionOf(sentence) === 'move' ? `word-${wordNumber(sentence.wrong, sentence.wrongAt ?? 0)}` : 'new');

/** One version of the sentence as words with their marks. */
export function sentenceUnits(sentence: CorrectedSentence, side: 'wrong' | 'right'): SentenceUnit[] {
  const { wrong, wrongAt } = sentence;
  const changedAt = side === 'wrong' ? wrongAt : sentence.rightAt;
  const changedNumber = wrongAt === undefined ? Infinity : wordNumber(wrong, wrongAt);
  const units: SentenceUnit[] = [];
  let opening: SentenceMark[] = [];
  let staying = 0;
  let marks = 0;
  sentence[side].forEach((text, at) => {
    if (isMark(text)) {
      const mark = { key: `mark-${marks}`, text };
      marks += 1;
      if (OPENING.test(text.traditional) || !units.length) opening.push(mark);
      else units[units.length - 1].after.push(mark);
      return;
    }
    const changed = at === changedAt;
    units.push({ key: changed ? changedKey(sentence, side) : `word-${staying < changedNumber ? staying : staying + 1}`, word: text, changed, at, before: opening, after: [] });
    if (!changed) staying += 1;
    opening = [];
  });
  return units;
}

/** A place a lifted word can go: its index among the other entries, and the side of the word it opens beside. */
export interface WordGap {
  to: number;
  unit: string;
  side: 'before' | 'after';
}

/** Every place the misplaced word can be put, except the one it came from. The right one has `to === rightAt`. */
export function wordGaps(sentence: CorrectedSentence): WordGap[] {
  const from = sentence.wrongAt ?? 0;
  // Position of an entry once the lifted word is out of the sentence.
  const without = (at: number) => (at > from ? at - 1 : at);
  return sentenceUnits(sentence, 'wrong').flatMap((unit) => {
    if (unit.changed) return [];
    const before = without(unit.at - unit.before.length);
    const after = without(unit.at + 1);
    return [
      ...(before !== from ? [{ to: before, unit: unit.key, side: 'before' as const }] : []),
      // Only a comma or the end of the sentence leaves room behind a word; otherwise the next word's gap is the same place.
      ...(unit.after.length && after !== from ? [{ to: after, unit: unit.key, side: 'after' as const }] : []),
    ];
  });
}

/**
 * Every way to repair the sentence with one word. Two neighbours in the wrong order can be put right by moving either
 * one, so a learner who picks the other neighbour is right too. The authored way comes first.
 */
export function waysToFix(sentence: CorrectedSentence): CorrectedSentence[] {
  if (correctionOf(sentence) !== 'move') return [sentence];
  const { wrong, right } = sentence;
  return [sentence, ...wrong.flatMap((word, wrongAt) => {
    if (isMark(word) || wrongAt === sentence.wrongAt) return [];
    const rest = wrong.filter((_, index) => index !== wrongAt);
    const gap = wordGaps({ ...sentence, wrongAt }).find(({ to }) =>
      right[to].traditional === word.traditional && plainText([...rest.slice(0, to), word, ...rest.slice(to)]) === plainText(right));
    return gap ? [{ ...sentence, wrongAt, rightAt: gap.to }] : [];
  })];
}

/** The sentence as plain text. */
export const plainText = (words: SentenceEntry[]) => words.map((word) => word.traditional).join('');

/** Authoring mistakes: the two versions may differ only in the marked word. */
export function correctedIssues(sentence: CorrectedSentence): string[] {
  const { wrong, right, wrongAt, rightAt } = sentence;
  if (wrongAt === undefined && rightAt === undefined) return ['mark the word that is wrong, missing or misplaced.'];
  const problems: string[] = [];
  if (wrongAt !== undefined && !(wrong[wrongAt] && !isMark(wrong[wrongAt]))) problems.push(`wrongAt ${wrongAt} is not a word of the wrong sentence.`);
  if (rightAt !== undefined && !(right[rightAt] && !isMark(right[rightAt]))) problems.push(`rightAt ${rightAt} is not a word of the right sentence.`);
  const rest = (words: SentenceEntry[], at?: number) => words.filter((_, index) => index !== at).map((word) => word.traditional).join('|');
  if (rest(wrong, wrongAt) !== rest(right, rightAt)) problems.push('the two sentences differ in more than the marked word.');
  if (plainText(wrong) === plainText(right)) problems.push('the wrong and right sentences are the same.');
  return problems;
}
