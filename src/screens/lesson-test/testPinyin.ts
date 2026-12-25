import type { RubyItem } from '../../types/ruby';
import { alignRubyPinyin, splitPinyinToSyllables } from '../../utils/pinyin/rubyPinyin';

const HAN = /\p{Script=Han}/u;
const DIGITS = /^[0-9]+$/;
const LATIN = /[\p{Script=Latin}\p{M}]+/gu;

/**
 * The text's characters with their syllables, or null when the pinyin doesn't fit them one to one (a notice that
 * spells its numbers out, 18:30 → shíbā diǎn sānshí): a wrong syllable over a character is worse than none.
 */
export function testRubyItems(text: string, pinyin: string): RubyItem[] | null {
  const items = alignRubyPinyin(text, pinyin);
  // A printed Latin word (KTV) is one syllable in the pinyin, and needs none over it.
  const characters = [...text].filter((char) => HAN.test(char)).length + (text.match(LATIN)?.length ?? 0);
  const syllables = splitPinyinToSyllables(pinyin).filter((syllable) => !DIGITS.test(syllable)).length;
  if (syllables !== characters || items.some((item) => HAN.test(item.char) && !item.pinyin)) return null;
  return items.map((item) => (HAN.test(item.char) ? item : { ...item, pinyin: undefined }));
}
