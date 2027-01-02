import { useChineseLang } from '../../../hooks/useChineseLang';
import { cn } from '../../../utils/cn';
import type { Choice } from '../data/types';
import { TuneIcon } from './TuneLines';

/** What an answer shows: letters, characters, a tune, or a puff of air. A drawing stands above its name. */
export function ChoiceFace({ choice }: { choice: Choice }) {
  const chineseLang = useChineseLang();
  return (
    <span className={cn('flex flex-col items-center justify-center gap-2', choice.tunes || choice.icon ? 'min-h-16' : 'min-h-11 text-2xl font-extrabold')}>
      {choice.icon && <PuffIcon isPuff={choice.icon === 'puff'} />}
      {choice.tunes && <TuneIcon tunes={choice.tunes} className={choice.tunes.length > 1 ? 'h-10 w-full max-w-28' : 'h-10'} />}
      {choice.hanzi && <span lang={chineseLang} translate="no" className="font-chinese text-4xl font-bold leading-none">{choice.hanzi}</span>}
      {choice.label && <span className={cn(choice.label.length > 8 && 'text-lg')}>{choice.label}</span>}
    </span>
  );
}

/** Lips with a strong breath, or with almost none. */
function PuffIcon({ isPuff }: { isPuff: boolean }) {
  return (
    <svg viewBox="0 0 44 32" fill="none" aria-hidden className="h-10 w-14 text-brand-primary" stroke="currentColor" strokeWidth={3.4} strokeLinecap="round">
      {isPuff ? <path d="M4 16h34M9 6.5c8 0 15 1 23 4M9 25.5c8 0 15-1 23-4" /> : <path d="M19 16h6" />}
    </svg>
  );
}
