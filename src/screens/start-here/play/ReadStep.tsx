import { useMemo, useState } from 'react';
import { ActionButton } from '../../../lib/widgets';
import { fullCard } from '../data/card';
import type { ReadStep as ReadStepData } from '../data/types';
import { Stage } from '../stage/Stage';
import { WordFigure } from '../stage/WordFigure';
import { Teacher } from '../Teacher';
import { useClips } from '../useClips';
import { Layout } from './Layout';
import { useGoOn } from './useGoOn';

/** Say it first, then hear it. The meaning comes with the sound. */
export function ReadStep({ step, onBeat, onDone }: { step: ReadStepData; onBeat: (done: number) => void; onDone: () => void }) {
  const clips = useClips();
  const [index, setIndex] = useState(0);
  const [isHeard, setIsHeard] = useState(false);
  const card = useMemo(() => fullCard({ word: step.words[index] }), [index, step]);
  const isLast = index === step.words.length - 1;
  const press = () => {
    if (!isHeard) { setIsHeard(true); clips.play(card.clips); return; }
    onBeat(index + 1);
    if (isLast) { onDone(); return; }
    clips.stop();
    setIsHeard(false);
    setIndex(index + 1);
  };
  useGoOn(press);
  return (
    <Layout
      teacher={<Teacher text={step.say} />}
      stage={(
        <Stage onReplay={isHeard ? () => clips.play(card.clips) : undefined} status={clips.status}>
          <WordFigure card={isHeard ? card : { ...card, meaning: '\u00a0' }} />
        </Stage>
      )}
      actions={<ActionButton variant="primary" size="lg" fullWidth onClick={press}>{!isHeard ? 'Check' : isLast ? 'Continue' : 'Next'}</ActionButton>}
    />
  );
}
