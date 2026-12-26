import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { cn } from '../../utils/cn';
import { numberToToneMarks } from '../../utils/pinyin/pinyin';
import { alignSentenceSyllables, type WordSyllable } from '../../utils/pinyin/pinyinTones';
import { toZhuyin, zhuyinInText, zhuyinLine, type ReadingStyle } from '../../utils/pinyin/zhuyin';

/**
 * How a reading is shown: pinyin, or zhuyin when the learner chose it. The app shell provides the choice once; outside
 * it (landing page, pages for search) readings are pinyin. Every screen shows readings through this file, so a new
 * screen can't forget zhuyin (tests/unit/readingsShown.test.ts).
 */
const ReadingStyleContext = createContext<ReadingStyle>('pinyin');
export const ReadingStyleProvider = ReadingStyleContext.Provider;
export const useReadingStyle = (): ReadingStyle => useContext(ReadingStyleContext);

const asPinyin = (pinyin: string | null | undefined) => numberToToneMarks(pinyin);
const asZhuyin = (pinyin: string | null | undefined) => (pinyin ? zhuyinLine(pinyin) : '');
/** For a label or a list of texts: a stored reading → the text to show. */
export const useReadingText = () => (useReadingStyle() === 'zhuyin' ? asZhuyin : asPinyin);

const sameText = (text: string) => text;
/** For meanings and explanations: the readings written behind Chinese words, "book (M: 本 běn)". */
export const useReadingsInText = () => (useReadingStyle() === 'zhuyin' ? zhuyinInText : sameText);

/** For quiz answers: what to show for a card's meaning, characters or pinyin. The value itself, which is compared, stays as stored. */
export function useChoiceText(attribute: 'meaning' | 'hanzi' | 'pinyin'): (value: string) => string {
  const readingText = useReadingText();
  const readingsInText = useReadingsInText();
  return attribute === 'pinyin' ? readingText : attribute === 'meaning' ? readingsInText : sameText;
}

/** A reading on one line, next to or under its word. `both`: zhuyin with the pinyin behind it, where a word is looked up. */
export function Reading({ pinyin, both = false }: { pinyin: string | null | undefined; both?: boolean }) {
  const zhuyin = useReadingStyle() === 'zhuyin';
  if (!zhuyin || !pinyin) return <>{numberToToneMarks(pinyin)}</>;
  const line = zhuyinLine(pinyin);
  return (
    <>
      <span lang="zh-Hant-TW" translate="no" className="zy-line">{line}</span>
      {both && line !== numberToToneMarks(pinyin) && (
        <>{' '}<span className="inline-block text-[0.72em] font-bold opacity-65">{numberToToneMarks(pinyin)}</span></>
      )}
    </>
  );
}

/** The zhuyin column alone, right of the character in the same `zy` span. */
export function ZhuyinColumn({ syllable }: { syllable: string | null | undefined }) {
  // "zhè/zhèi": the first one; there is room for one column.
  const parts = syllable ? toZhuyin(syllable.split('/')[0]) : null;
  if (!parts) return null;
  return (
    <span aria-hidden="true" lang="zh-Hant-TW" translate="no" className="zy-col">
      {parts.tone === '˙' && <u>˙</u>}
      {parts.symbols.map((symbol, index) => <b key={index}>{symbol}</b>)}
      {parts.tone && parts.tone !== '˙' && <i>{parts.tone}</i>}
    </span>
  );
}

/** One character with its zhuyin. It stays ordinary text, so lines break where Chinese lines may break. */
export function WithZhuyin({ syllable, beforeMark = false, className, children }: {
  syllable: string | null | undefined;
  /** A comma or full stop follows: no extra air. */
  beforeMark?: boolean;
  className?: string;
  children: ReactNode;
}) {
  if (!syllable || !toZhuyin(syllable.split('/')[0])) return className ? <span className={className}>{children}</span> : <>{children}</>;
  return <span className={cn('zy', beforeMark && 'zy-end', className)}>{children}<ZhuyinColumn syllable={syllable} /></span>;
}

/** Marks that never start a line, so the character before them keeps close. */
export const CLOSING_MARK = /^[，。、；：？！」』）,.;:?!)]+$/;

/** The syllables to put beside a text's characters: only for zhuyin, and only when every character has one. */
export function useSyllablesBeside(text: string, pinyin: string | null | undefined, show = true): (WordSyllable | null)[] | null {
  const zhuyin = useReadingStyle() === 'zhuyin' && show;
  return useMemo(() => {
    const syllables = zhuyin && pinyin ? alignSentenceSyllables(text, pinyin) : null;
    return syllables?.every((syllable) => !syllable || toZhuyin(syllable.text.split('/')[0])) ? syllables : null;
  }, [zhuyin, text, pinyin]);
}

interface ReadTextProps { text: string; pinyin: string | null | undefined; show?: boolean }

/** Chinese whose reading, in pinyin, stands on a line under it (`ReadingUnder`); zhuyin goes beside the characters instead. */
export function ReadText({ text, pinyin, show = true }: ReadTextProps) {
  const syllables = useSyllablesBeside(text, pinyin, show);
  if (!syllables) return <>{text}</>;
  const chars = Array.from(text);
  return (
    <span className="zy-text">
      {chars.map((char, index) => (syllables[index]
        ? <WithZhuyin key={index} syllable={syllables[index].text} beforeMark={CLOSING_MARK.test(chars[index + 1] ?? '')}>{char}</WithZhuyin>
        : char))}
    </span>
  );
}

/** The line under a `ReadText` (or a sentence given `useSyllablesBeside`): nothing when the zhuyin is beside the characters. */
export function ReadingUnder({ text, pinyin, show = true, as: Tag = 'span', className }: ReadTextProps & { as?: 'span' | 'p'; className?: string }) {
  const beside = useSyllablesBeside(text, pinyin, show);
  if (!show || !pinyin || beside) return null;
  return <Tag className={className}><Reading pinyin={pinyin} /></Tag>;
}
