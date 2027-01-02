import type { ReactNode } from 'react';
import { ActionButton, IconActionButton, SpeakerIcon } from '../../../lib/widgets';
import { cn } from '../../../utils/cn';
import type { SpeakerStatus } from '../../../hooks/useAudioPending';

interface StageProps {
  children: ReactNode;
  /** Replays what is on the stage; left out when there is nothing to hear yet, or a big speaker is the stage itself. */
  onReplay?: () => void;
  status?: SpeakerStatus;
  corner?: ReactNode;
  /** The other things of this step, one tap away. */
  keys?: ReactNode;
  /** The picture, the mouth or the chart goes to the edges. */
  bleed?: boolean;
  /** The answer was right, or the word is built. */
  isRight?: boolean;
}

/** The one big surface everything is shown on. It fills the room between the teacher and the buttons, on every screen. */
export function Stage({ children, onReplay, status = null, corner, keys, bleed = false, isRight = false }: StageProps) {
  return (
    <section className={cn('relative flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-feature border-2 bg-ui-surface transition-colors duration-200', isRight ? 'border-feedback-success' : 'border-ui-border')}>
      {corner && <div className="absolute left-4 top-3 z-10">{corner}</div>}
      {onReplay && (
        <IconActionButton variant="quiet" label="Play it again" onClick={onReplay} icon={<SpeakerIcon status={status} size={26} />} className="absolute right-2 top-2 z-10" />
      )}
      <div className={cn('flex min-h-0 w-full flex-1 flex-col', !bleed && 'px-4 py-4')}>
        <div className="sh-fit flex min-h-0 w-full flex-1 flex-col items-center justify-center">{children}</div>
      </div>
      {keys && <div className="flex shrink-0 flex-wrap justify-center gap-2.5 px-3 pb-4 md:gap-3 md:pb-6">{keys}</div>}
    </section>
  );
}

/** A key under the stage: shows its thing and says it. */
export function StageKey({ isOn, label, onPress, children }: { isOn: boolean; label?: string; onPress: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={isOn} aria-label={label} onClick={onPress}
      className={cn('tactile flex h-14 min-w-14 items-center justify-center gap-2 rounded-compact border-2 px-3 text-2xl font-extrabold leading-none focus-ring md:h-16 md:min-w-16',
        isOn ? 'border-brand-primary bg-brand-primary-soft text-brand-primary-deep' : 'border-ui-border bg-ui-surface text-ui-ink-strong hover:bg-ui-hover')}>
      {children}
    </button>
  );
}

/** Listening only: the app's big speaker button. */
export function BigSpeaker({ onPress, status }: { onPress: () => void; status: SpeakerStatus }) {
  return (
    <ActionButton aria-label="Play audio" size="lg" radius="feature" onClick={onPress} className="h-28 w-28 !p-0 tall:h-32 tall:w-32 md:h-36 md:w-36">
      <SpeakerIcon status={status} size={64} className="text-brand-on-primary" />
    </ActionButton>
  );
}
