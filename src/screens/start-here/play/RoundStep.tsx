import { useEffect, useMemo, useRef, useState } from 'react';
import { PracticeChoiceButton, getPracticeChoiceState } from '../../../features/practice';
import { useNumberKeySelection } from '../../../hooks/useNumberKeySelection';
import { cn } from '../../../utils/cn';
import { fullCard } from '../data/card';
import type { Clip, RoundItem, RoundStep as RoundStepData, Shown } from '../data/types';
import { ChoiceFace } from '../stage/ChoiceFace';
import { BigSpeaker, Stage } from '../stage/Stage';
import { TuneIcon } from '../stage/TuneLines';
import { WordFigure } from '../stage/WordFigure';
import { Teacher } from '../Teacher';
import { useClips } from '../useClips';
import { Layout } from './Layout';

interface RoundStepProps {
  step: RoundStepData;
  autoPlay: boolean;
  /** Called for the first answer to every question. */
  onFirstTry: (item: RoundItem, isRight: boolean) => void;
  onBeat: (done: number) => void;
  onDone: () => void;
}

const COLUMNS = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' } as const;
/** A right answer stays long enough to be read and heard. */
const REST_MS = 650;

/**
 * Quick questions on one stage. Right: the word appears where the speaker was, is said once, and the next one comes by
 * itself. Wrong: both versions are played, and tapping the right one goes on. What was missed comes back once.
 */
export function RoundStep({ step, autoPlay, onFirstTry, onBeat, onDone }: RoundStepProps) {
  const clips = useClips();
  const [queue, setQueue] = useState(() => step.items.map((item) => ({ item, isAgain: false })));
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  /** The answer whose version is being played after a wrong pick. */
  const [sounding, setSounding] = useState<number | null>(null);
  const { item, isAgain } = queue[index];
  const card = useMemo(() => fullCard(item), [item]);
  const choices = item.choices ?? step.choices ?? [];
  const shown: Shown = item.show ?? step.show ?? 'sound';
  const isRight = picked === item.answer;
  const isAnswered = picked !== null;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (shown === 'sound' && autoPlay) {
      const start = setTimeout(() => clips.play(card.clips), 300);
      return () => clearTimeout(start);
    }
    return undefined;
    // A question is read out once, when it comes up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const next = () => {
    clearTimeout(timer.current);
    clips.stop();
    const done = queue.slice(0, index + 1).filter((entry) => !entry.isAgain).length;
    onBeat(done);
    if (index + 1 >= queue.length) { onDone(); return; }
    setPicked(null);
    setSounding(null);
    setIndex(index + 1);
  };

  const playVersions = (first: number) => {
    const order = [first, item.answer];
    clips.play(order.map((choice) => item.versions![choice]), { onStart: (at) => setSounding(order[at]), onEnd: () => setSounding(null) });
  };

  const pick = (choice: number) => {
    if (isAnswered) {
      // After a wrong answer: the right one goes on, another one is heard again.
      if (isRight) return;
      if (choice === item.answer) next();
      else if (item.versions) clips.play([item.versions[choice]], { onStart: () => setSounding(choice), onEnd: () => setSounding(null) });
      return;
    }
    const right = choice === item.answer;
    setPicked(choice);
    if (!isAgain) onFirstTry(item, right);
    if (right) {
      // Silent or blocked sound must not hold the round up.
      const goOn = () => { clearTimeout(timer.current); timer.current = setTimeout(next, REST_MS); };
      timer.current = setTimeout(next, 4000);
      clips.play(card.clips, { onEnd: goOn });
      return;
    }
    if (!isAgain) setQueue((entries) => [...entries, { item, isAgain: true }]);
    if (item.versions) playVersions(choice);
    else clips.play(card.clips);
  };
  useNumberKeySelection({ items: choices, onSelect: (choice) => pick(choices.indexOf(choice)), disabled: isRight, onDebugAnswer: () => pick(item.answer) });

  const line = isAnswered && !isRight ? item.because ?? (item.versions ? 'Hear the difference? Tap the right one.' : 'Not this one. Tap the right one.') : item.ask ?? step.ask;
  const replay = () => clips.play(card.clips as Clip[]);
  return (
    <Layout
      teacher={<Teacher text={line} />}
      stage={(
        <Stage isRight={isRight} onReplay={shown !== 'sound' || isAnswered ? replay : undefined} status={clips.status}>
          {!isAnswered && shown === 'sound' ? <BigSpeaker onPress={replay} status={clips.status} /> : (
            <div key={`${index}-${isAnswered}`} className={cn('flex flex-col items-center gap-[3cqh]', isAnswered && 'sh-reveal')}>
              {isAnswered && item.tunes && <TuneIcon tunes={item.tunes} className="sh-tune-answer" />}
              {isAnswered ? <WordFigure card={card} />
                : <WordFigure card={{ ...card, pinyin: shown === 'pinyin' ? card.pinyin : '', hanzi: shown === 'hanzi' ? card.hanzi : '', meaning: shown === 'meaning' ? card.meaning : '' }} />}
            </div>
          )}
        </Stage>
      )}
      actions={(
        <div className={cn('grid gap-3', COLUMNS[item.choices && item.choices.length < 3 && step.columns === 3 ? 2 : step.columns ?? 1])}>
          {choices.map((choice, at) => (
            <PracticeChoiceButton key={`${index}-${at}`} compact state={getPracticeChoiceState(picked === at, isAnswered, at === item.answer)} pressed={sounding === at}
              aria-label={choice.label ? undefined : `Answer ${at + 1}`} onClick={() => pick(at)} className={cn(sounding !== null && sounding !== at && 'opacity-60')}>
              <ChoiceFace choice={choice} />
            </PracticeChoiceButton>
          ))}
        </div>
      )}
    />
  );
}
