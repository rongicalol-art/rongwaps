import teacherPicture from '../../assets/images/start-here-teacher.webp';
import { say } from '../../utils/interfaceText';
import { cn } from '../../utils/cn';
import type { Look } from './data/types';

/** `_word_` in a line is set in the accent colour, or in the colour of the piece the line is about. */
export function Line({ text, look }: { text: string; look?: Look }) {
  const accent = look === 'ini' || look === 'fin' || look === 'tone' ? `sh-${look}` : 'text-brand-primary-deep';
  return say(text).split('_').map((part, index) => (index % 2 ? <strong key={index} translate="no" className={cn('font-black', accent)}>{part}</strong> : <span key={index} translate="no">{part}</span>));
}

/** The teacher and what she says: one short line, always in the same place. The row keeps the height of two lines. */
export function Teacher({ text, look }: { text: string; look?: Look }) {
  return (
    <div className="flex min-h-24 w-full items-start gap-3.5 lg:min-h-0">
      <img src={teacherPicture} alt="" className="size-14 shrink-0 rounded-full border-2 border-ui-border bg-[var(--sh-portrait)] object-cover md:size-16" />
      <div className="sh-bubble relative mt-1 rounded-feature border-2 border-ui-border bg-ui-surface px-4 py-2.5 lg:px-5 lg:py-3.5">
        <p aria-live="polite" className="text-base font-bold leading-snug text-ui-ink-strong text-pretty lg:text-xl"><Line text={text} look={look} /></p>
      </div>
    </div>
  );
}
