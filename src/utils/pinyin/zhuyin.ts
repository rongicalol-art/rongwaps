import { stripTones } from '../../data/pinyinTables';
import { isHanziChar } from '../characters/hanzi';
import { syllableToBopomofo } from './bopomofo';
import { numberToToneMarks } from './pinyin';
import { splitPinyinWordToSyllables } from './pinyinSyllables';
import { alignWordSyllables, getPinyinTone } from './pinyinTones';

/** How readings are written: the learner's choice in Settings. All content is stored in pinyin; zhuyin is made from it. */
export type ReadingStyle = 'pinyin' | 'zhuyin';

export interface ZhuyinSyllable {
  symbols: string[];
  /** ˊ ˇ ˋ after the symbols, ˙ (light tone) before them, '' for the first tone. */
  tone: string;
}

/** Syllables the cloud voice isn't asked for: 嗯 (ń, ńg) and the Taiwan reading of 崖 (yái). */
const EXTRA: Record<string, string> = { n: 'ㄣ', ng: 'ㄣ', yai: 'ㄧㄞ' };
const MARKS = ['', '', 'ˊ', 'ˇ', 'ˋ', '˙'];

const known = new Map<string, ZhuyinSyllable | null>();

/** One pinyin syllable as it is written in zhuyin; null when it isn't Mandarin (a Latin letter, "biáng"). */
export function toZhuyin(syllable: string): ZhuyinSyllable | null {
  const key = syllable.toLowerCase().normalize('NFC');
  let result = known.get(key);
  if (result === undefined) {
    const extra = EXTRA[stripTones(key)];
    const text = extra ? extra + MARKS[getPinyinTone(key)] : syllableToBopomofo(key);
    const tone = /[ˊˇˋ˙]$/.exec(text ?? '')?.[0] ?? '';
    // The r of yìdiǎnr stands beside 兒 without a mark of its own.
    result = key === 'r' ? { symbols: ['ㄦ'], tone: '' }
      : text ? { symbols: Array.from(tone ? text.slice(0, -1) : text), tone } : null;
    known.set(key, result);
  }
  return result;
}

const LETTERS = /([A-Za-zÀ-ɏḿ'’‘]+)/;
/** KTV, the A of A棟, "B:": Latin letters written as such, never a syllable. */
const LATIN = /^[A-Z]+$/;

/** Pinyin on a line of its own, in zhuyin: "Péngyǒu ne?" → "ㄆㄥˊ ㄧㄡˇ ˙ㄋㄜ?". What isn't Mandarin stays as it is. */
export function zhuyinLine(pinyin: string): string {
  return numberToToneMarks(pinyin).normalize('NFC').split(LETTERS).map((part) => {
    if (!LETTERS.test(part) || LATIN.test(part)) return part;
    const syllables = splitPinyinWordToSyllables(part).map(toZhuyin);
    if (!syllables.every((syllable) => syllable !== null)) return part;
    return syllables.map(({ symbols, tone }) => (tone === '˙' ? tone + symbols.join('') : symbols.join('') + tone)).join(' ');
  }).join('');
}

const HAN = String.raw`[㐀-鿿]`;
/** Characters with their reading right behind: 最 (zuì), 乃(nǎi), 件 jiàn in a measure-word note. */
const PAIR = new RegExp(String.raw`(${HAN}+)(\s*[(（]\s*|\s+)([A-Za-zÀ-ɏḿ'’ ]+?)(?=\s*[)）,，;；/]|$)`, 'gu');
const TONE_MARK = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i;

/**
 * Zhuyin for the readings inside an explanation or a meaning, only where the characters stand right before them and
 * every character gets one syllable. A sound mentioned by itself ("You hear yíxià") stays pinyin, and so does any other
 * word: English "歌(song)" has no tone mark, and accents alone prove nothing in Vietnamese.
 */
export function zhuyinInText(text: string): string {
  if (!TONE_MARK.test(text)) return text;
  return text.replace(PAIR, (whole, chars: string, between: string, reading: string) => (
    TONE_MARK.test(reading) && Array.from(chars).every(isHanziChar) && alignWordSyllables(chars, reading)?.every((syllable) => syllable && toZhuyin(syllable.text))
      ? chars + between + zhuyinLine(reading) : whole));
}
