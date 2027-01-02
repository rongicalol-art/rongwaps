import type { Tone, Tune } from '../data/types';

/**
 * One beat of speech as a line, in a box 100 wide and 100 high (top = high voice). The shapes follow the recordings:
 * tone 3 said alone dips and comes back up, inside a word it stays low.
 */
const TUNE_LINES: Record<Exclude<Tune, 'light'>, string> = {
  1: 'M6 10 L94 10',
  2: 'M6 58 C38 58 66 42 94 8',
  3: 'M6 52 C22 78 34 92 50 92 C68 92 80 70 94 34',
  low: 'M6 66 C26 86 52 94 94 92',
  4: 'M6 6 C34 14 66 52 94 94',
};
/** A light beat is a short touch: low after a falling tone, higher after a low one. */
const lightLine = (before: Tune | undefined) => {
  const y = before === 'low' || before === 3 ? 42 : before === 1 ? 52 : before === 2 ? 46 : 74;
  return `M34 ${y} L62 ${y + 4}`;
};

export const tuneLine = (tune: Tune, before?: Tune): string => (tune === 'light' ? lightLine(before) : TUNE_LINES[tune]);

/** The tone marks as they are printed, in a box 26 wide and 10 high. */
export const MARK_LINES: Record<Tone, string> = { 1: 'M3 5 H23', 2: 'M6 8.5 L20 1.5', 3: 'M4 1.5 L13 8.5 L22 1.5', 4: 'M6 1.5 L20 8.5' };

export const TONE_OF = (pinyin: string): Tone | null => {
  const mark = /[\u0304\u0301\u030c\u0300]/.exec(pinyin.normalize('NFD'))?.[0];
  return mark ? ({ '\u0304': 1, '\u0301': 2, '\u030c': 3, '\u0300': 4 } as const)[mark] ?? null : null;
};

/** Which letter of a final carries the mark: a, o or e first, otherwise the last vowel (ui, iu) or the only one. */
export function markedLetter(fin: string): number {
  for (const vowel of ['a', 'o', 'e']) if (fin.includes(vowel)) return fin.indexOf(vowel);
  return Math.max(...['i', 'u', 'ü'].map((vowel) => fin.lastIndexOf(vowel)), 0);
}
