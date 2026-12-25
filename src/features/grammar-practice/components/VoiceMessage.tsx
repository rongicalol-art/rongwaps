import { ActionButton, AppIcon, RongWapsCharacterPortrait } from '../../../lib/widgets';
import type { ListenClip } from '../../../types/models';
import { cn } from '../../../utils/cn';
import { getCharacterForSpeaker } from '../../../utils/lesson/speakerCharacters';
import { useClip } from '../useClip';

/** Heights (%) of the wave's bars: fixed, so a message always looks the same. */
const WAVE = [30, 55, 80, 45, 95, 60, 35, 70, 50, 90, 40, 65, 85, 45, 30, 60];

/**
 * The recording a listening item asks about, as a voice message: the speaker's portrait (a narrator has none), play,
 * and a wave that lights up while it plays. It never starts by itself: the sentence before it may still be playing.
 */
export function VoiceMessage({ clip, who }: { clip: Pick<ListenClip, 'file' | 'start' | 'end'>; who?: string }) {
  const { state, play } = useClip(clip);
  const character = who ? getCharacterForSpeaker(who) : null;
  const playing = state === 'playing';
  return (
    <div className="flex items-start gap-3">
      {character && <RongWapsCharacterPortrait character={character} label={who ?? ''} className="size-[52px] shrink-0 rounded-b-xl [filter:var(--portrait-glow)]" />}
      <div className="min-w-0">
        <div className={cn('flex w-fit items-center gap-3 rounded-control border-2 border-b-4 border-ui-divider border-b-ui-border bg-ui-surface py-3 pl-3 pr-4', character && 'rounded-tl-xs')}>
          <ActionButton aria-label={playing ? 'Playing the recording' : 'Play the recording'} size="md" variant="primary" className="w-14 !px-0" onClick={() => play(true)}>
            <AppIcon name="audio" size={26} />
          </ActionButton>
          <span className="flex h-9 items-center gap-[3px]" aria-hidden="true">
            {WAVE.map((height, index) => (
              <span key={index} style={{ height: `${height}%` }} className={cn('w-1 rounded-xs transition-colors duration-200', playing ? 'bg-brand-primary' : 'bg-ui-border')} />
            ))}
          </span>
        </div>
        {state === 'failed' && <p role="status" className="mt-2 text-sm font-extrabold text-ui-muted-strong">The recording would not play. Tap to try again, or skip.</p>}
      </div>
    </div>
  );
}
