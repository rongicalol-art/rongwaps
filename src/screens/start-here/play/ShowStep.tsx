import { useEffect, useMemo, useState } from 'react';
import { IconActionButton, ActionButton, AppIcon } from '../../../lib/widgets';
import { useChineseLang } from '../../../hooks/useChineseLang';
import { cn } from '../../../utils/cn';
import { fullCard } from '../data/card';
import type { ChartStep, ShowStep as ShowStepData, SpellingStep } from '../data/types';
import { MOUTH_SOUNDS } from '../mouth/mouthSounds';
import { PinyinChart } from '../PinyinChart';
import { CharacterFigure } from '../stage/CharacterFigure';
import { MouthFigure } from '../stage/MouthFigure';
import { SceneFigure } from '../stage/SceneFigure';
import { SpellingFigure } from '../stage/SpellingFigure';
import { Stage, StageKey } from '../stage/Stage';
import { TuneFigure } from '../stage/TuneFigure';
import { TuneIcon } from '../stage/TuneLines';
import { WordFigure } from '../stage/WordFigure';
import { Teacher } from '../Teacher';
import { useClips } from '../useClips';
import { Layout } from './Layout';
import { useGoOn } from './useGoOn';

interface ShowStepProps {
  step: ShowStepData | SpellingStep | ChartStep;
  autoPlay: boolean;
  onBeat: (done: number) => void;
  onDone: () => void;
}

/** How long the mouth takes to get ready before it speaks. */
const MOUTH_READY_MS = 420;
const SLOW_RATE = 0.6;
/** Time for a tune to become its mark, and to be seen there. */
const MARK_REST_MS = 1500;

/** The teacher explains: one line at a time, with the thing she talks about on the stage. */
export function ShowStep({ step, autoPlay, onBeat, onDone }: ShowStepProps) {
  const chineseLang = useChineseLang();
  const clips = useClips();
  const cards = useMemo(() => (step.k === 'show' ? step.cards.map(fullCard) : []), [step]);
  const [beatIndex, setBeatIndex] = useState(0);
  const beat = step.beats[beatIndex];
  const [on, setOn] = useState(beat.on ?? 0);
  const [isSlow, setIsSlow] = useState(false);
  /** The card being said, and how many recordings have started: the figures move with it. */
  const [heard, setHeard] = useState({ card: -1, count: 0 });
  const isMouth = step.k === 'show' && step.figure === 'mouth';
  const card = cards[on];

  const sayCard = (index: number, rate = isSlow ? SLOW_RATE : 1) => {
    setOn(index);
    const sound = cards[index].sound;
    clips.play(sound ? [MOUTH_SOUNDS[sound].au] : cards[index].clips, {
      rate,
      onStart: () => setHeard((last) => ({ card: index, count: last.count + 1 })),
    });
  };

  // Every line brings its own sound with it.
  useEffect(() => {
    const next = beat.on ?? on;
    setOn(next);
    if (!autoPlay || beat.hear === 'none' || cards.length === 0) return clips.stop;
    if (beat.hear === 'all') {
      clips.play(cards.flatMap(({ clips: all }) => all.slice(0, 1)), {
        gapMs: beat.look === 'marks' ? MARK_REST_MS : undefined,
        onStart: (index) => { setOn(index); setHeard((last) => ({ card: index, count: last.count + 1 })); },
      });
      return clips.stop;
    }
    const timer = setTimeout(() => sayCard(next), isMouth ? MOUTH_READY_MS : 250);
    return () => { clearTimeout(timer); clips.stop(); };
    // A line starts its sound once, when it comes up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beatIndex]);

  const isLast = beatIndex === step.beats.length - 1;
  const goOn = () => {
    onBeat(beatIndex + 1);
    if (isLast) onDone();
    else setBeatIndex(beatIndex + 1);
  };
  useGoOn(goOn);

  const count = heard.card === on ? heard.count : 0;
  const figure = () => {
    if (step.k === 'chart') return <PinyinChart />;
    if (step.k === 'spelling') return <SpellingFigure rows={step.rows} onPlay={(row) => clips.play([row.word])} />;
    switch (step.figure) {
      case 'word': return <WordFigure card={card} look={beat.look} />;
      case 'tune': return <TuneFigure card={card} look={beat.look} heard={count} />;
      case 'mouth': return <MouthFigure sound={card.sound!} heard={count} rate={isSlow ? SLOW_RATE : 1} />;
      case 'character': return <CharacterFigure card={card} />;
      case 'scene': return <SceneFigure picture={step.picture} cards={cards} on={on} onPlay={sayCard} />;
    }
  };

  const hasKeys = step.k === 'show' && step.figure !== 'scene' && cards.length > 1;
  return (
    <Layout
      teacher={<Teacher text={beat.say} look={beat.look} />}
      stage={(
        <Stage
          bleed={step.k === 'chart' || isMouth || (step.k === 'show' && step.figure === 'scene')}
          onReplay={card && !(step.k === 'show' && step.figure === 'scene') ? () => sayCard(on) : undefined}
          status={clips.status}
          corner={isMouth && (
            <IconActionButton variant="quiet" size="md" label={isSlow ? 'Normal speed' : 'Slow'} aria-pressed={isSlow} className={isSlow ? 'bg-brand-primary-soft text-brand-primary-deep' : undefined} icon={<AppIcon name="slowAudio" size={26} />}
              onClick={() => { setIsSlow(!isSlow); sayCard(on, isSlow ? 1 : SLOW_RATE); }} />
          )}
          keys={hasKeys && cards.map((item, index) => (
            <StageKey key={index} isOn={index === on} label={item.sound ?? item.pinyin} onPress={() => sayCard(index)}>
              {step.figure === 'tune' && item.tunes?.length === 1 ? <TuneIcon tunes={item.tunes} className="h-6" />
                : item.sound ? <span translate="no">{item.sound}</span>
                  : <span lang={chineseLang} translate="no" className={cn('font-chinese whitespace-nowrap', item.hanzi.length > 1 && 'text-xl')}>{item.hanzi}</span>}
            </StageKey>
          ))}
        >
          {figure()}
        </Stage>
      )}
      actions={<ActionButton variant="primary" size="lg" fullWidth onClick={goOn}>{isLast ? 'Continue' : 'Next'}</ActionButton>}
    />
  );
}
