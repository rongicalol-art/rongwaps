import { useRef, useState } from 'react';
import { ActionButton, ScreenHeader } from '../../lib/widgets';
import { SessionComplete } from '../../features/practice';
import { useAppStore } from '../../store/useAppStore';
import { READY_CHECK, READY_CHECK_PASS, START_HERE_LESSONS } from './data';
import { RoundStep } from './play/RoundStep';
import { Layout } from './play/Layout';
import { Stage } from './stage/Stage';
import { Teacher } from './Teacher';

interface ReadyCheckProps { onPass: () => void; onLeave: () => void; onOpenLesson: (lessonId: number) => void; onGoToLesson1: () => void }

/** Questions from all over Start here. A pass opens Lesson 1; otherwise it names the lesson worth another look. */
export function ReadyCheck({ onPass, onLeave, onOpenLesson, onGoToLesson1 }: ReadyCheckProps) {
  const autoPlay = useAppStore((state) => state.autoPlayAudio);
  const [done, setDone] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [startedAt] = useState(() => Date.now());
  const missed = useRef<number[]>([]);
  const total = READY_CHECK.items.length;
  const right = total - missed.current.length;

  if (isFinished && right >= READY_CHECK_PASS) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col">
        <SessionComplete headline="You’re ready!" words={[]} pct={Math.round((right / total) * 100)} pctLabel="First try" seconds={Math.max(1, Math.round((Date.now() - startedAt) / 1000))} onContinue={onGoToLesson1} />
      </div>
    );
  }
  const weakest = START_HERE_LESSONS.find(({ id }) => id === missed.current[0]);
  return (
    <>
      <ScreenHeader variant="window" onClose={onLeave} progress={(done / total) * 100} social={false} />
      {!isFinished ? (
        <RoundStep step={READY_CHECK} autoPlay={autoPlay} onBeat={setDone}
          onFirstTry={(item, isRight) => { if (!isRight) missed.current.push((item as typeof READY_CHECK.items[number]).lesson); }}
          onDone={() => { setIsFinished(true); if (total - missed.current.length >= READY_CHECK_PASS) onPass(); }} />
      ) : (
        <Layout
          teacher={<Teacher text="Almost. One more look, and you have it." />}
          stage={(
            <Stage>
              <span className="text-[5.5rem] font-extrabold leading-none text-ui-ink-strong md:text-[7rem]">{right} / {total}</span>
              <span className="mt-3 text-xl font-bold text-ui-muted-strong">right on the first try</span>
            </Stage>
          )}
          actions={(
            <div className="flex flex-col gap-2">
              {weakest && <ActionButton variant="primary" size="lg" fullWidth onClick={() => onOpenLesson(weakest.id)}>{`Repeat “${weakest.title}”`}</ActionButton>}
              <ActionButton variant="quiet" fullWidth onClick={onGoToLesson1}>Go to Lesson 1 anyway</ActionButton>
            </div>
          )}
        />
      )}
    </>
  );
}
