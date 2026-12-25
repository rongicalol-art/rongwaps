import { useCallback, useEffect, useRef, useState } from 'react';
import { audioService } from '../../services/audioService';
import { useAppStore } from '../../store/useAppStore';
import type { ListenClip } from '../../types/models';

export type ClipState = 'idle' | 'playing' | 'failed';

/** Plays one stretch of a book recording (never text-to-speech) at the learner's speed, and says whether it is playing. */
export function useClip({ file, start, end }: Pick<ListenClip, 'file' | 'start' | 'end'>) {
  const rate = useAppStore((state) => state.pronunciationRate);
  const [state, setState] = useState<ClipState>('idle');
  const latestRate = useRef(rate);
  latestRate.current = rate;
  /** Each play gets a number; a play that was replaced or stopped no longer touches the button. */
  const run = useRef(0);

  /** `tapped`: say so when the recording cannot play. A clip that starts by itself stays quiet about it. */
  const play = useCallback((tapped: boolean) => {
    const token = run.current + 1;
    run.current = token;
    setState('playing');
    void audioService.playRange(file, start, end, {
      rate: latestRate.current,
      onUnavailable: () => { if (run.current === token) setState(tapped ? 'failed' : 'idle'); },
    }).then(() => { if (run.current === token) setState((now) => (now === 'failed' ? now : 'idle')); });
  }, [file, start, end]);

  useEffect(() => () => { run.current += 1; audioService.pause(); }, [play]);

  return { state, play };
}
