import { useEffect, useMemo, useState } from 'react';
import { PracticeChoiceButton } from '../../../features/practice';
import { ActionButton } from '../../../lib/widgets';
import { useChineseLang } from '../../../hooks/useChineseLang';
import { useNumberKeySelection } from '../../../hooks/useNumberKeySelection';
import { cn } from '../../../utils/cn';
import { fullCard, wordOf } from '../data/card';
import type { BuildStep as BuildStepData, Tone } from '../data/types';
import { Stage } from '../stage/Stage';
import { TuneIcon } from '../stage/TuneLines';
import { WordFigure } from '../stage/WordFigure';
import { Teacher } from '../Teacher';
import { useClips } from '../useClips';
import { Layout } from './Layout';
import { useGoOn } from './useGoOn';

interface BuildStepProps { step: BuildStepData; autoPlay: boolean; onFirstTry: (isRight: boolean) => void; onDone: () => void }

const SLOTS = ['ini', 'fin', 'tone'] as const;
const SLOT_NAMES = { ini: 'Initial', fin: 'Final', tone: 'Tone' } as const;

/** Put it together: the pieces of a syllable, or the words of a sentence, one at a time and in order. */
export function BuildStep({ step, autoPlay, onFirstTry, onDone }: BuildStepProps) {
  const chineseLang = useChineseLang();
  const clips = useClips();
  const card = useMemo(() => fullCard(step), [step]);
  const { syllable, sentence } = step;
  const goal: Array<string | Tone> = syllable ? [syllable.pieces.ini, syllable.pieces.fin, syllable.pieces.tone] : sentence!.words;
  const [placed, setPlaced] = useState(0);
  const [wrong, setWrong] = useState<string | Tone | null>(null);
  const [hasMissed, setHasMissed] = useState(false);
  const isBuilt = placed === goal.length;
  // The words of a sentence lie in an order of their own, always the same.
  const bank = useMemo(() => (sentence ? [...sentence.extra, ...sentence.words].sort((a, b) => wordOf(a)!.hanzi.localeCompare(wordOf(b)!.hanzi, 'zh-Hant')) : []), [sentence]);
  const options: Array<string | Tone> = syllable ? [syllable.ini, syllable.fin, syllable.tone][Math.min(placed, 2)] : bank;

  useEffect(() => {
    if (!autoPlay || !syllable) return undefined;
    const start = setTimeout(() => clips.play(card.clips), 300);
    return () => clearTimeout(start);
    // Heard once, as the step opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (option: string | Tone) => {
    if (isBuilt) return;
    if (option !== goal[placed]) { setWrong(option); setHasMissed(true); return; }
    setWrong(null);
    setPlaced(placed + 1);
    if (placed + 1 === goal.length) {
      onFirstTry(!hasMissed);
      clips.play(card.clips);
    } else if (sentence) clips.play([option as string]);
  };
  const isUsed = (option: string | Tone) => Boolean(sentence && sentence.words.slice(0, placed).includes(option as string));
  useNumberKeySelection({ items: options, onSelect: (option) => { if (!isUsed(option)) pick(option); }, disabled: isBuilt, onDebugAnswer: () => pick(goal[placed]) });
  useGoOn(isBuilt ? onDone : null);

  return (
    <Layout
      teacher={<Teacher text={step.say} />}
      stage={(
        <Stage isRight={isBuilt} onReplay={syllable || isBuilt ? () => clips.play(card.clips) : undefined} status={clips.status}>
          {syllable && (isBuilt ? <div className="sh-reveal"><WordFigure card={card} /></div> : (
            <div className="grid w-full max-w-sm grid-cols-3 gap-4 text-center md:max-w-md">
              {SLOTS.map((slot, at) => (
                <div key={slot} className={cn(`sh-${slot}`, 'flex flex-col items-center gap-3 transition-opacity duration-300', at > placed && 'opacity-35')}>
                  <span className={cn('flex h-28 w-full items-center justify-center rounded-feature border-[3px] text-6xl font-extrabold leading-none md:h-36 md:text-7xl', at < placed ? 'sh-reveal border-transparent' : 'border-dashed border-current')}>
                    {at < placed && (slot === 'tone' ? <TuneIcon tunes={[syllable.pieces.tone]} className="h-12" /> : <span translate="no">{syllable.pieces[slot]}</span>)}
                  </span>
                  <span className="text-lg font-bold md:text-xl">{SLOT_NAMES[slot]}</span>
                </div>
              ))}
            </div>
          ))}
          {sentence && (
            <div className="flex flex-col items-center gap-8">
              <span className="text-center text-2xl font-extrabold text-ui-ink-strong md:text-3xl">{step.meaning}</span>
              <div className="flex flex-wrap items-end justify-center gap-3">
                {sentence.words.map((key, at) => {
                  const word = wordOf(key)!;
                  return (
                    <span key={key} className="flex min-w-14 flex-col items-center border-b-4 border-ui-border pb-1.5">
                      <span translate="no" className={cn('text-base font-bold text-ui-muted-strong md:text-lg', at >= placed && 'invisible')}>{word.pinyin}</span>
                      <span lang={chineseLang} className={cn('font-chinese text-5xl font-bold leading-tight text-ui-ink-strong md:text-6xl', at >= placed ? 'invisible' : 'sh-reveal')}>{word.hanzi}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </Stage>
      )}
      actions={isBuilt ? <ActionButton variant="primary" size="lg" fullWidth onClick={onDone}>Continue</ActionButton> : (
        <div className={syllable ? cn('grid gap-3', options.length === 2 ? 'grid-cols-2' : 'grid-cols-3') : 'flex flex-wrap justify-center gap-2 md:gap-3'}>
          {options.map((option) => (
            <PracticeChoiceButton key={`${syllable ? placed : ''}-${option}`} compact state={wrong === option ? 'wrong' : 'idle'} disabled={isUsed(option)} onClick={() => pick(option)}
              className={cn(sentence && 'w-auto', isUsed(option) && 'opacity-25')} aria-label={typeof option === 'number' ? `Tone ${option}` : undefined}>
              {typeof option === 'number' ? <ChoiceTone tone={option} /> : sentence ? <span lang={chineseLang} translate="no" className="font-chinese whitespace-nowrap text-2xl md:text-3xl">{wordOf(option)!.hanzi}</span> : <span translate="no" className="flex min-h-11 items-center justify-center text-3xl font-extrabold">{option}</span>}
            </PracticeChoiceButton>
          ))}
        </div>
      )}
    />
  );
}

const ChoiceTone = ({ tone }: { tone: Tone }) => <span className="flex min-h-11 items-center justify-center"><TuneIcon tunes={[tone]} className="h-10" /></span>;
