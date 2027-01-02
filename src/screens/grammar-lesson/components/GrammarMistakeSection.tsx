import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'motion/react';
import { AppIcon, ReadingUnder, ReadText } from '../../../lib/widgets';
import { useChineseLang } from '../../../hooks/useChineseLang';
import { useWordFlip } from '../../../hooks/useWordFlip';
import type { CorrectedSentence, GrammarMistake, GrammarWordToken, SentenceEntry } from '../../../types/models';
import { cn } from '../../../utils/cn';
import { sentenceUnits, type SentenceUnit } from '../../../utils/grammar/correctedSentence';
import { GrammarFocusText } from './GrammarFocusText';

interface GrammarMistakeSectionProps {
  pageId: string;
  mistake: GrammarMistake;
  characterPreference: 'traditional' | 'simplified';
  showPinyin: boolean;
  showTranslation: boolean;
  focusTerms?: string[];
  contextTokens: GrammarWordToken[];
  onOpenWord: (word: string) => void;
}

/** The beats of the correction (ms after the panel comes into view): the copy appears, is put right, and says why. */
const BEATS = [900, 1500, 2300] as const;

/** Words of one clause stay together, so a long sentence breaks at its comma. */
function clauses(units: SentenceUnit[]): SentenceUnit[][] {
  return units.reduce<SentenceUnit[][]>((groups, unit) => {
    const last = groups[groups.length - 1];
    if (last && !/[，；]$/.test(last[last.length - 1].after.map((mark) => mark.text.traditional).join(''))) last.push(unit);
    else groups.push([unit]);
    return groups;
  }, []);
}

function SentenceLine({ sentence, fixed, script, showPinyin }: { sentence: CorrectedSentence; fixed: boolean; script: 'traditional' | 'simplified'; showPinyin: boolean }) {
  const lang = useChineseLang();
  const textOf = (text: SentenceEntry) => (script === 'simplified' && text.simplified ? text.simplified : text.traditional);
  // A missing word leaves a red blank where it belongs, so the wrong line shows what is wrong with it.
  const missing = !fixed && sentence.wrongAt === undefined;
  return (
    <span lang={lang} className="flex min-w-0 flex-wrap gap-y-1.5 text-2xl [--zy-leading:1.5] font-black leading-tight text-ui-ink-strong">
      {clauses(sentenceUnits(sentence, fixed || missing ? 'right' : 'wrong')).map((clause) => (
        <span key={clause[0].key} className="flex flex-wrap">
          {clause.map((unit) => (
            <span key={unit.key} className="inline-flex whitespace-nowrap">
              {unit.before.map((mark) => <span key={mark.key} data-word={mark.key} className="font-chinese">{textOf(mark.text)}</span>)}
              {unit.changed && missing ? (
                <span aria-hidden="true" className="mx-[0.12em] w-[0.9em] self-end border-b-[3px] border-feedback-danger" />
              ) : (
                <span
                  data-word={unit.key}
                  data-changed={unit.changed ? '' : undefined}
                  className={cn('inline-flex flex-col items-center', unit.changed && (fixed ? 'text-feedback-success-text' : 'text-feedback-danger-text'))}
                >
                  <span className="font-chinese"><ReadText text={textOf(unit.word)} pinyin={unit.word.pinyin} show={showPinyin} /></span>
                  {/* Under the word, as in the examples above. */}
                  <ReadingUnder text={textOf(unit.word)} pinyin={unit.word.pinyin} show={showPinyin} className={cn('mx-0.5 mt-1 text-[11px] font-extrabold leading-none sm:text-xs', !unit.changed && 'text-brand-primary-text')} />
                </span>
              )}
              {unit.after.map((mark) => <span key={mark.key} data-word={mark.key} className="font-chinese">{textOf(mark.text)}</span>)}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

/**
 * "Watch out": a mistake learners often make with this point. The wrong sentence comes first; its copy below then
 * puts itself right (the word hops to its place, is swapped, leaves or comes in), and one line says why. It plays
 * once, when the learner gets there.
 */
export function GrammarMistakeSection({
  pageId, mistake, characterPreference, showPinyin, showTranslation, focusTerms, contextTokens, onOpenWord,
}: GrammarMistakeSectionProps) {
  const reduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const seen = useInView(rootRef, { once: true, amount: 0.7 });
  const [beat, setBeat] = useState(0);
  const step = reduceMotion ? BEATS.length : beat;
  const fixed = step >= 2;
  const capture = useWordFlip(copyRef, fixed ? 'right' : 'wrong');

  useEffect(() => {
    if (!seen || reduceMotion) return undefined;
    const timers = BEATS.map((ms, index) => window.setTimeout(() => {
      if (index === 1) capture(true);
      setBeat(index + 1);
    }, ms));
    return () => timers.forEach(window.clearTimeout);
  }, [capture, reduceMotion, seen]);

  // The space for every line is there from the start, so nothing below moves while it plays.
  const shown = (from: number) => cn('transition-opacity duration-[400ms] motion-reduce:transition-none', step < from && 'opacity-0');
  return (
    <section
      ref={rootRef}
      aria-labelledby={`mistake-${pageId}`}
      className="overflow-hidden rounded-feature border-2 border-ui-border border-b-[length:var(--depth-lg)] bg-ui-surface"
    >
      <h2
        id={`mistake-${pageId}`}
        className="border-b-2 border-ui-divider bg-ui-canvas px-5 py-3 text-[13px] font-black uppercase tracking-widest text-ui-muted-strong sm:px-6"
      >
        Watch out
      </h2>
      <div className="flex flex-col gap-3 px-5 pb-5 pt-4 sm:px-6 sm:py-5">
        <div className="flex items-start gap-3">
          <AppIcon name="close" size={26} className="mt-0.5 shrink-0 text-feedback-danger" />
          <span className="sr-only">Wrong:</span>
          <SentenceLine sentence={mistake} fixed={false} script={characterPreference} showPinyin={showPinyin} />
        </div>
        <div className={cn('flex items-start gap-3', shown(1))}>
          <AppIcon name="check" size={26} className="mt-0.5 shrink-0 text-feedback-success" />
          <div className="min-w-0">
            <span className="sr-only">Right:</span>
            <div ref={copyRef} className="relative"><SentenceLine sentence={mistake} fixed={fixed} script={characterPreference} showPinyin={showPinyin} /></div>
            {showTranslation && <p className={cn('ui-translation mt-1 text-[15px] sm:text-base', shown(3))}>{mistake.english}</p>}
          </div>
        </div>
        <p className={cn('text-[15px] font-bold leading-snug text-ui-ink sm:text-base', shown(3))}>
          <GrammarFocusText text={mistake.why} terms={focusTerms} contextTokens={contextTokens} characterPreference={characterPreference} onOpenWord={onOpenWord} />
        </p>
      </div>
    </section>
  );
}
