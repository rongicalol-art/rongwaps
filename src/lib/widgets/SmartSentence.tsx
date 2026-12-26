import { useEffect, useLayoutEffect, useState, useMemo, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '../../utils/cn';
import { chineseLang } from '../../utils/characters/chineseLang';
import { useSentenceSegments, useSentenceWordHover, sentenceLookupHandlers, type HoveredWordState } from './useSentenceLookup';
export { registerSentenceLookupHandlers } from './useSentenceLookup';
export { useSentenceSegments, useSentenceWordHover, sentenceLookupHandlers } from './useSentenceLookup';
export type { HoveredWordState } from './useSentenceLookup';
import { calculateTooltipPlacement, type TooltipPlacement } from '../../utils/browser/tooltipPosition';
import { AppIcon } from './AppIcon';
import { CLOSING_MARK, Reading, useReadingsInText, useReadingStyle, WithZhuyin } from './Reading';
import type { WordSyllable } from '../../utils/pinyin/pinyinTones';
import { splitDialogueTurns } from '../../utils/lesson/dialogueTurns';
import { splitWordRanges } from '../../utils/vocabulary/wordForms';

/** The end of a clause or sentence, with any closing quote after the mark. 、 lists things inside a clause (碗筷、刀叉), so it is none. */
const CLAUSE_END = /[，；：。？！,;?!][」』）)]*$/;
/** Characters that fit on a phone's flashcard line: beside the play button (first line), and on the lines below it. */
const FIRST_LINE = 12;
const FULL_LINE = 15;
/** The same with zhuyin beside each character. */
const FIRST_LINE_ZHUYIN = 6;
const FULL_LINE_ZHUYIN = 7;

export interface SmartSentenceProps {
  text: string;
  className?: string;
  highlightTerms?: string[];
  highlightClassName?: (term: string) => string;
  onWordClick?: (word: string) => void;
  tokens?: Array<{ traditional: string; simplified?: string; pinyin?: string; meaning?: string }>;
  characterPreference?: 'traditional' | 'simplified';
  wordClassName?: string;
  /** One syllable per character of `text` (see alignWordSyllables): each word shows its pinyin above it, or each hanzi its zhuyin beside it. */
  syllables?: (WordSyllable | null)[] | null;
  /**
   * Course examples: each "A："/"B：" turn on its own line with a hanging label, and long lines wrap at the commas.
   * An example always uses its word, so a word the sentence splits (生他的氣) is highlighted in its two parts.
   */
  exampleLayout?: boolean;
}

interface HighlightRange {
  start: number;
  end: number;
  className?: string;
}

function findHighlightRanges(text: string, highlightTerms: string[], highlightClassName: ((term: string) => string) | undefined, splitWords: boolean): HighlightRange[] {
  const terms = Array.from(new Set(highlightTerms.filter(Boolean)))
    .sort((a, b) => b.length - a.length);
  const ranges: HighlightRange[] = [];

  terms.forEach((term) => {
    let start = text.indexOf(term);
    while (start >= 0) {
      ranges.push({ start, end: start + term.length, className: highlightClassName?.(term) });
      start = text.indexOf(term, start + term.length);
    }
  });

  if (ranges.length === 0 && splitWords) return splitWordRanges(text, terms).map(([start, end]) => ({ start, end }));
  return ranges;
}

/** The classes of the highlight a character is in, if any. */
function highlightAt(ranges: HighlightRange[], index: number): string | undefined {
  const range = ranges.find(({ start, end }) => index >= start && index < end);
  return range && (range.className || 'font-black text-brand-primary-text');
}

function renderHighlightedText(text: string, startIndex: number, ranges: HighlightRange[], syllables?: (WordSyllable | null)[] | null, zhuyin = false, beforeMark = false): ReactNode {
  if (syllables && zhuyin) {
    const chars = Array.from(text);
    // The highlight goes on the character and its column, so a marked phrase is marked without gaps.
    return chars.map((char, offset) => {
      const at = startIndex + offset;
      return (
        <WithZhuyin
          key={offset}
          syllable={syllables[at]?.text}
          beforeMark={beforeMark && offset === chars.length - 1}
          className={highlightAt(ranges, at)}
        >
          {char}
        </WithZhuyin>
      );
    });
  }
  if (syllables) {
    // One reading per word (xiànzài over 現在): characters keep their natural spacing.
    const reading = Array.from(text).map((_, offset) => syllables[startIndex + offset]?.text ?? '').join('');
    const glyphs = renderHighlightedText(text, startIndex, ranges);
    return reading ? (
      <ruby className="[ruby-align:center]">
        {glyphs}
        <rt aria-hidden="true" className="px-0.5 pb-0.5 font-sans text-[11px] font-semibold leading-none tracking-normal text-ui-muted-strong">{reading}</rt>
      </ruby>
    ) : glyphs;
  }
  if (ranges.length === 0) return text;

  const parts: Array<{ text: string; className?: string }> = [];
  let index = 0;

  while (index < text.length) {
    const className = highlightAt(ranges, startIndex + index);
    const previous = parts.at(-1);
    if (previous && previous.className === className) previous.text += text[index];
    else parts.push({ text: text[index], className });
    index += 1;
  }

  return parts.map((part, partIndex) => part.className ? (
    <span key={partIndex} className={part.className}>
      {part.text}
    </span>
  ) : part.text);
}

const NO_HIGHLIGHTS: string[] = [];
const NO_TOKENS: NonNullable<SmartSentenceProps['tokens']> = [];

export function SmartSentence({
  text,
  className = '',
  highlightTerms = NO_HIGHLIGHTS,
  highlightClassName,
  onWordClick,
  tokens = NO_TOKENS,
  characterPreference = 'traditional',
  wordClassName,
  syllables,
  exampleLayout = false,
}: SmartSentenceProps) {
  // An example's own word (豆花) is one word in it, however the browser would cut the line.
  const authoredWords = useMemo(() => [...tokens.map(token =>
    characterPreference === 'simplified' && token.simplified ? token.simplified : token.traditional,
  ), ...(exampleLayout ? highlightTerms : [])], [tokens, characterPreference, exampleLayout, highlightTerms]);
  const displaySegments = useSentenceSegments(text, authoredWords);
  const zhuyin = useReadingStyle() === 'zhuyin' && Boolean(syllables);
  const { hoveredWord, activeWordKey, enter, leave, keepOpen, closeTooltip } = useSentenceWordHover();
  const activePlayAudio = sentenceLookupHandlers.playAudio;
  const reduceMotion = useReducedMotion();
  const turns = useMemo(() => (exampleLayout ? splitDialogueTurns(text) : null), [exampleLayout, text]);
  const highlightRanges = useMemo(
    () => findHighlightRanges(text, highlightTerms, highlightClassName, exampleLayout),
    [highlightTerms, text, highlightClassName, exampleLayout],
  );
  useEffect(() => { closeTooltip(); }, [text, characterPreference, closeTooltip]);
  const contextFor = (word: string) => tokens.find(token => (
    characterPreference === 'simplified' && token.simplified ? token.simplified : token.traditional
  ) === word);

  const renderSegment = (seg: (typeof displaySegments)[number], idx: number) => {
    const isClickable = seg.isWordLike && /\p{Script=Han}/u.test(seg.segment);
    const wordKey = `${idx}-${seg.segment}`;
    const content = renderHighlightedText(seg.segment, seg.index, highlightRanges, syllables, zhuyin, CLOSING_MARK.test(displaySegments[idx + 1]?.segment ?? ''));
    const isCurrentWordActive = activeWordKey === wordKey || hoveredWord?.word === seg.segment;

    if (isClickable) {
      return (
        <button
          key={wordKey}
          type="button"
          // Named by the word itself (not an English label), so it is read in the sentence's Chinese voice.
          aria-description="Open in the dictionary"
          onPointerEnter={(e) => { if (e.pointerType !== 'touch') enter(e.currentTarget, seg.segment, wordKey, contextFor(seg.segment)); }}
          onPointerLeave={leave}
          onFocus={(e) => enter(e.currentTarget, seg.segment, wordKey, contextFor(seg.segment))}
          onBlur={leave}
          onClick={(e) => {
            e.stopPropagation();
            closeTooltip();
            if (onWordClick) {
              onWordClick(seg.segment);
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('app:select-dictionary-word', { detail: { word: seg.segment } }),
              );
            }
          }}
          className={cn(
            wordClassName,
            '-mx-0.5 cursor-pointer rounded-xs px-0.5 align-baseline transition-colors focus-ring-inline',
            isCurrentWordActive
              ? 'bg-brand-primary/10 text-brand-primary-text'
              : 'hover:bg-brand-primary/10 hover:text-brand-primary-text focus-visible:bg-brand-primary/10 focus-visible:text-brand-primary-text active:bg-brand-primary/20',
          )}
        >
          {content}
        </button>
      );
    }
    return (
      <span key={wordKey} className="align-baseline">
        {content}
      </span>
    );
  };

  // Closing marks never start a line: they ride with the word before them.
  const renderGlued = (segments: typeof displaySegments) => segments.map((seg, i) => {
    if (i > 0 && CLOSING_MARK.test(seg.segment)) return null;
    let end = i + 1;
    while (end < segments.length && CLOSING_MARK.test(segments[end].segment)) end += 1;
    return end > i + 1
      ? <span key={`glue-${seg.index}`} className="whitespace-nowrap">{segments.slice(i, end).map((part) => renderSegment(part, displaySegments.indexOf(part)))}</span>
      : renderSegment(seg, displaySegments.indexOf(seg));
  });

  // Wrap at clause punctuation: a clause moves to the next line whole. A long one flows like plain text, so it can
  // share a phone's line with the play button instead of leaving the button on a line of its own.
  const [firstLine, fullLine] = zhuyin ? [FIRST_LINE_ZHUYIN, FULL_LINE_ZHUYIN] : [FIRST_LINE, FULL_LINE];
  const textStart = turns?.[0].start ?? 0;
  /** `labelEm`: the width a hanging speaker label takes from each of the turn's lines. */
  const renderRange = (start: number, end: number, labelEm = 0) => {
    const taken = Math.ceil((labelEm * fullLine) / FULL_LINE);
    const clauses: (typeof displaySegments)[] = [[]];
    displaySegments.forEach((seg) => {
      if (seg.index < start || seg.index >= end) return;
      const clause = clauses.at(-1)!;
      const ended = CLAUSE_END.test(clause.map((part) => part.segment).join(''));
      if (ended && !CLOSING_MARK.test(seg.segment)) clauses.push([seg]); else clause.push(seg);
    });
    return clauses.filter((c) => c.length > 0).map((clause, i) => {
      const last = clause.at(-1)!;
      const fits = last.index + last.segment.length - clause[0].index <= (clause[0].index === textStart ? firstLine : fullLine) - taken;
      return <span key={i} className={fits ? 'inline-block max-w-full' : undefined}>{renderGlued(clause)}</span>;
    });
  };

  const sentence = exampleLayout
        ? (turns ?? [{ speaker: null, start: 0, end: text.length }]).map((turn) => {
            const wideLabel = (turn.speaker?.length ?? 0) > 1;
            return (
              // Each speaker or numbered example on its own line with a hanging label. Plain blocks (not a grid) so lines below a floated play button get the full width back.
              <span
                key={turn.start}
                className={cn(
                  'block',
                  turn.speaker && (wideLabel ? 'pl-[2.2em]' : 'pl-[1.2em]'),
                )}
              >
                {turn.speaker && (
                  <span
                    className={cn(
                      'inline-block font-sans',
                      wideLabel ? '-ml-[2.2em] min-w-[2.2em] pr-1' : '-ml-[1.2em] min-w-[1.2em]',
                    )}
                  >
                    <span className="text-[0.6em] font-black text-ui-muted">{turn.speaker}</span>
                  </span>
                )}
                {renderRange(turn.start, turn.end, turn.speaker ? (wideLabel ? 2.2 : 1.2) : 0)}
              </span>
            );
          })
        : renderGlued(displaySegments);

  return (
    <span lang={chineseLang(characterPreference)} className={cn(exampleLayout ? 'block' : 'inline', className)}>
      {zhuyin ? <span className={cn('zy-text', exampleLayout && 'block')}>{sentence}</span> : sentence}

      {hoveredWord && typeof document !== 'undefined' && (
        <SentenceWordTooltipPortal
          data={hoveredWord}
          reduceMotion={Boolean(reduceMotion)}
          onMouseEnter={keepOpen}
          onMouseLeave={leave}
          onPlayAudio={activePlayAudio ? () => activePlayAudio(hoveredWord.word, hoveredWord.info?.pinyin) : undefined}
        />
      )}
    </span>
  );
}

export function SentenceWordTooltipPortal({
  data,
  reduceMotion,
  onMouseEnter,
  onMouseLeave,
  onPlayAudio,
  actions,
}: {
  data: HoveredWordState;
  reduceMotion: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onPlayAudio?: () => void;
  actions?: ReactNode;
}) {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const readingsInText = useReadingsInText();
  const [placement, setPlacement] = useState<TooltipPlacement>(() =>
    calculateTooltipPlacement(data.anchor, { width: 260, height: 90 }),
  );

  useLayoutEffect(() => {
    if (!tooltipRef.current) return;
    const width = tooltipRef.current.offsetWidth || 260;
    const height = tooltipRef.current.offsetHeight || 90;
    setPlacement(calculateTooltipPlacement(data.anchor, { width, height }));
  }, [data.anchor, data.info]);

  const pinyin = data.info?.pinyin;
  const definitions = data.info?.definitions || [];
  const fallbackParts = data.info?.fallbackParts || [];

  return createPortal(
    <div
      data-sentence-word-tooltip="true"
      className="pointer-events-auto fixed z-popover"
      style={{
        left: placement.left,
        top: placement.top,
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Invisible bridge over the anchor gap to prevent mouse leaving during transit */}
      <div
        aria-hidden="true"
        className={cn(
          'absolute left-0 w-full pointer-events-auto',
          placement.above ? '-bottom-3 h-3' : '-top-3 h-3',
        )}
      />
      <motion.div
        ref={tooltipRef}
        role="tooltip"
        aria-label={`${data.word} definition`}
        initial={{ opacity: 0, scale: 0.97, y: placement.above ? 4 : -4 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={reduceMotion ? { duration: 0 } : { duration: 0.12, ease: 'easeOut' }}
        className="relative w-72 max-w-[88vw] select-none rounded-feature bg-ui-inverse px-3.5 py-2.5 text-left shadow-ambient-lg"
      >
        <div className="flex items-start justify-between gap-2.5">
          {/* Word + Pinyin */}
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 pt-0.5">
            <span lang="zh-Hant" className="font-chinese text-lg font-black leading-tight text-ui-on-inverse">
              {data.word}
            </span>
            {pinyin && (
              <span className="font-sans text-xs font-black tracking-wide text-ui-on-inverse/70">
                <Reading pinyin={pinyin} both />
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {/* Quick Pronounce Speaker */}
            {onPlayAudio && (
              <button
                type="button"
                aria-label={`Hear ${data.word}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onPlayAudio();
                }}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ui-on-inverse/75 transition-colors hover:bg-ui-on-inverse/10 hover:text-ui-on-inverse focus-ring"
              >
                <AppIcon name="audio" size={15} />
              </button>
            )}
            {actions ?? sentenceLookupHandlers.renderActions?.(data)}
          </div>
        </div>

        <div className="max-h-[38vh] overflow-y-auto overscroll-contain">
        {/* Content */}
        {data.loading ? (
          <div className="mt-2 space-y-1" aria-hidden="true">
            <div className="h-3 w-3/4 animate-pulse rounded-xs bg-ui-on-inverse/20" />
            <div className="h-3 w-1/2 animate-pulse rounded-xs bg-ui-on-inverse/15" />
          </div>
        ) : definitions.length > 0 ? (
          <div className="mt-1.5 space-y-0.5">
            {definitions.map((def, idx) => (
              <p
                key={idx}
                className="font-sans text-xs leading-snug break-words text-ui-on-inverse/85"
              >
                {definitions.length > 1 && (
                  <span className="mr-1 text-ui-on-inverse/40">{idx + 1}.</span>
                )}
                {readingsInText(def)}
              </p>
            ))}
          </div>
        ) : fallbackParts.length > 0 ? (
          <div className="mt-1.5 space-y-1">
            <p className="text-xs font-black uppercase tracking-wider text-ui-on-inverse/45">
              Read as words
            </p>
            <div className="space-y-1">
              {fallbackParts.map((part, idx) => (
                <div key={idx} className="flex min-w-0 items-baseline gap-1.5 text-xs">
                  <span lang="zh-Hant" className="font-chinese font-black text-ui-on-inverse">{part.word}</span>
                  {part.pinyin && (
                    <span className="font-sans font-bold text-ui-on-inverse/55"><Reading pinyin={part.pinyin} /></span>
                  )}
                  {part.definition && (
                    <span className="truncate text-ui-on-inverse/75">{readingsInText(part.definition)}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-1 font-sans text-xs font-semibold text-ui-on-inverse/50">
            No local definition found
          </p>
        )}

        </div>

        {/* Pointer Arrow */}
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute h-0 w-0 border-x-4 border-x-transparent',
            placement.above
              ? 'top-full border-t-4 border-t-ui-ink-strong'
              : 'bottom-full border-b-4 border-b-ui-ink-strong',
          )}
          style={{ left: placement.arrowLeft }}
        />
      </motion.div>
    </div>,
    document.querySelector('[data-sentence-tooltip-host]') || document.body,
  );
}
