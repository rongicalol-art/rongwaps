import type { CSSProperties } from 'react';
import { cn } from '../../../utils/cn';
import type { Look, Pieces } from '../data/types';
import { MARK_LINES, markedLetter } from './tunes';

interface SyllableProps {
  pieces: Pieces;
  /** Which piece the line is about; the others step back. */
  look?: Look;
  className?: string;
  style?: CSSProperties;
}

const isAbout = (look: Look | undefined, piece: 'ini' | 'fin' | 'tone') => look === undefined || look === 'all' || look === 'pieces' || look === piece;

/** A syllable with its three pieces in their own colours: initial, final, tone. */
export function Syllable({ pieces, look, className, style }: SyllableProps) {
  const at = markedLetter(pieces.fin);
  const piece = (name: 'ini' | 'fin' | 'tone') => cn(`sh-${name}`, 'transition-opacity duration-300', !isAbout(look, name) && 'opacity-20');
  return (
    <span className={cn('inline-flex items-baseline justify-center font-extrabold leading-none', className)} style={style}>
      {pieces.ini && <span className={piece('ini')}>{pieces.ini}</span>}
      {Array.from(pieces.fin).map((letter, index) => (
        <span key={index} className="relative inline-block">
          {/* The mark is its own shape, so it can have its own colour; an i gives its dot away for it. */}
          <span className={piece('fin')}>{index === at && letter === 'i' ? 'ı' : letter}</span>
          {index === at && (
            <svg viewBox="0 0 26 10" aria-hidden data-tone-mark className={cn(piece('tone'), 'absolute left-1/2 h-[0.15em] w-[0.39em] -translate-x-1/2 overflow-visible', letter === 'ü' ? 'bottom-[1.04em]' : 'bottom-[0.82em]')}>
              <path d={MARK_LINES[pieces.tone]} fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </span>
      ))}
    </span>
  );
}
