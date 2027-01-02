import type { CSSProperties } from 'react';
import { useChineseLang } from '../../../hooks/useChineseLang';
import { cn } from '../../../utils/cn';
import type { FullCard } from '../data/card';
import type { Look } from '../data/types';
import { Syllable } from './Syllable';

/** The sizes in startHere.css follow the room on the stage and how many letters have to fit. */
export const letters = (text: string) => ({ '--sh-n': text.length }) as CSSProperties;
const step = (isBack: boolean) => cn('transition-opacity duration-300', isBack && 'opacity-15');

/** A word, large. Most lines are about one part of it, and then the other parts step back. */
export function WordFigure({ card, look = 'all' }: { card: FullCard; look?: Look }) {
  const chineseLang = useChineseLang();
  if (card.pieces && look !== 'all' && look !== 'hanzi' && look !== 'pinyin') {
    return (
      <div className="flex flex-col items-center gap-[6cqh]">
        <Syllable pieces={card.pieces} look={look} className="sh-pieces" style={letters(card.pinyin)} />
        <WordLine card={card} />
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center text-center">
      <span translate="no" className={cn('font-extrabold leading-tight text-ui-ink-strong', card.hanzi || card.meaning ? 'sh-reading' : 'sh-pieces', step(look === 'hanzi'))} style={letters(card.pinyin)}>{card.pinyin}</span>
      {card.hanzi && <span lang={chineseLang} className={cn('sh-hanzi font-chinese font-bold leading-[1.2] text-ui-ink-strong', step(look === 'pinyin'))} style={letters(card.hanzi)}>{card.hanzi}</span>}
      {card.meaning && <span className={cn(card.hanzi || card.pinyin ? 'sh-meaning font-bold text-ui-muted-strong' : 'text-5xl font-extrabold text-ui-ink-strong md:text-6xl', step(look !== 'all'))}>{card.meaning}</span>}
    </div>
  );
}

/** The word below its enlarged pinyin: small characters and the meaning, on one line. */
export function WordLine({ card }: { card: FullCard }) {
  const chineseLang = useChineseLang();
  return (
    <p className="sh-meaning flex items-center gap-3 font-bold text-ui-muted-strong">
      {card.hanzi && <span lang={chineseLang} className="sh-reading font-chinese text-ui-ink-strong">{card.hanzi}</span>}
      {card.meaning}
    </p>
  );
}
