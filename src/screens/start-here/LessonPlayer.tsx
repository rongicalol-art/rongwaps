import { useCallback, useEffect, useMemo, useState } from 'react';
import { SessionComplete } from '../../features/practice';
import { ScreenHeader } from '../../lib/widgets';
import { useAppStore } from '../../store/useAppStore';
import { fullCard } from './data/card';
import type { Clip, StartHereLesson, Step } from './data/types';
import { MOUTH_SOUNDS } from './mouth/mouthSounds';
import { BuildStep } from './play/BuildStep';
import { ReadStep } from './play/ReadStep';
import { RoundStep } from './play/RoundStep';
import { ShowStep } from './play/ShowStep';
import { usePreloadedClips } from './useClips';

/** How many things there are to do in a step, for the progress bar. */
const sizeOf = (step: Step) => (step.k === 'round' ? step.items.length : step.k === 'read' ? step.words.length : step.k === 'build' ? 1 : step.beats.length);

function clipsOf(lesson: StartHereLesson): Clip[] {
  return lesson.steps.flatMap((step): Clip[] => {
    if (step.k === 'show') return step.cards.flatMap((card) => (card.sound ? [MOUTH_SOUNDS[card.sound].au] : fullCard(card).clips));
    if (step.k === 'round') return step.items.flatMap((item) => [...fullCard(item).clips, ...item.versions ?? []]);
    if (step.k === 'build') return fullCard(step).clips;
    return step.k === 'read' ? step.words : step.k === 'spelling' ? step.rows.map(({ word }) => word) : [];
  });
}

/** The words a lesson used, for its end screen. */
function wordsOf(lesson: StartHereLesson): string[] {
  const words = lesson.steps.flatMap((step) => (step.k === 'show' ? step.cards : step.k === 'round' ? step.items : step.k === 'read' ? step.words.map((word) => ({ word })) : []));
  return [...new Set(words.filter(({ word }) => word).map((item) => fullCard(item).hanzi))];
}

interface LessonPlayerProps {
  lesson: StartHereLesson;
  /** The lesson was worked through to its end. */
  onFinish: (lessonId: number) => void;
  onLeave: () => void;
}

export function LessonPlayer({ lesson, onFinish, onLeave }: LessonPlayerProps) {
  const autoPlay = useAppStore((state) => state.autoPlayAudio);
  const [index, setIndex] = useState(0);
  const [beats, setBeats] = useState(0);
  const [tries, setTries] = useState({ right: 0, all: 0 });
  const [startedAt] = useState(() => Date.now());
  const step = lesson.steps[index] as Step | undefined;
  const sizes = useMemo(() => lesson.steps.map(sizeOf), [lesson]);
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const done = sizes.slice(0, index).reduce((sum, size) => sum + size, 0) + beats;
  usePreloadedClips(useMemo(() => clipsOf(lesson), [lesson]));

  const onDone = useCallback(() => {
    setBeats(0);
    setIndex((at) => at + 1);
  }, []);
  const onTry = useCallback((isRight: boolean) => setTries((last) => ({ right: last.right + (isRight ? 1 : 0), all: last.all + 1 })), []);

  const isFinished = !step;
  useEffect(() => {
    if (!isFinished) return;
    onFinish(lesson.id);
  }, [isFinished, lesson.id, onFinish, startedAt]);

  if (!step) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col">
        <SessionComplete headline={`${lesson.title}: done!`} words={wordsOf(lesson)} pct={tries.all ? Math.round((tries.right / tries.all) * 100) : null} pctLabel="First try"
          seconds={Math.max(1, Math.round((Date.now() - startedAt) / 1000))} onContinue={onLeave} />
      </div>
    );
  }
  return (
    <>
      <ScreenHeader variant="window" onClose={onLeave} progress={(done / total) * 100} social={false} />
      {(step.k === 'show' || step.k === 'spelling' || step.k === 'chart') && <ShowStep key={index} step={step} autoPlay={autoPlay} onBeat={setBeats} onDone={onDone} />}
      {step.k === 'round' && <RoundStep key={index} step={step} autoPlay={autoPlay} onFirstTry={(_, isRight) => onTry(isRight)} onBeat={setBeats} onDone={onDone} />}
      {step.k === 'build' && <BuildStep key={index} step={step} autoPlay={autoPlay} onFirstTry={onTry} onDone={onDone} />}
      {step.k === 'read' && <ReadStep key={index} step={step} onBeat={setBeats} onDone={onDone} />}
    </>
  );
}
