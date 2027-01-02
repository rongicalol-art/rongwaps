import { useEffect, useRef } from 'react';
import { splitSyllables, type FullCard } from '../data/card';
import type { Look } from '../data/types';
import { Syllable } from './Syllable';
import { TuneLines } from './TuneLines';
import { WordLine } from './WordFigure';

/** The tune of a word above its letters. `marks`: once it has been said, the line shrinks into the tone mark. */
export function TuneFigure({ card, look, heard }: { card: FullCard; look?: Look; heard: number }) {
  const figure = useRef<HTMLDivElement>(null);
  const tunes = card.tunes ?? [];
  const syllables = tunes.length > 1 ? splitSyllables(card.pinyin) : [];

  useEffect(() => {
    const drawing = figure.current?.querySelector('svg');
    const line = figure.current?.querySelector<SVGGElement>('[data-line]');
    const mark = figure.current?.querySelector<SVGElement>('[data-tone-mark]');
    if (look !== 'marks' || !heard || !drawing || !line || !mark || matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const from = line.getBoundingClientRect();
    const to = mark.getBoundingClientRect();
    /** Pixels on the screen for one unit of the drawing. */
    const unit = drawing.getBoundingClientRect().height / drawing.viewBox.baseVal.height;
    const there = `translate(${(to.left + to.width / 2 - from.left - from.width / 2) / unit}px, ${(to.top + to.height / 2 - from.top - from.height / 2) / unit}px) scale(${to.width / from.width})`;
    const delay = card.beats?.[0][1] ?? 600;
    // It flies to its letter and stays away; only when nothing follows does the line come back beside its mark.
    const fly = line.animate([
      { transform: 'none', opacity: 1, easing: 'cubic-bezier(.5, 0, .2, 1)' },
      { transform: there, opacity: 1, offset: 0.4 }, { transform: there, opacity: 0, offset: 0.44 },
      { transform: 'none', opacity: 0, offset: 0.45 }, { transform: 'none', opacity: 0, offset: 0.8 }, { transform: 'none', opacity: 1 },
    ], { delay, duration: 1700 });
    const appear = mark.animate([{ opacity: 0 }, { opacity: 0, offset: 0.39 }, { opacity: 1, offset: 0.42 }, { opacity: 1 }], { delay, duration: 1700, fill: 'backwards' });
    return () => { fly.cancel(); appear.cancel(); };
  }, [card, heard, look]);

  return (
    <div ref={figure} className="flex w-full max-w-md flex-col items-center gap-[4cqh] md:max-w-lg">
      <div className="flex w-full justify-center">
        <TuneLines tunes={tunes} beats={card.beats} heard={heard} className="sh-tune-lines max-w-full" />
      </div>
      <div className="flex w-full flex-col items-center gap-[2cqh] text-center">
        {card.pieces ? <Syllable pieces={card.pieces} look={look === 'marks' ? 'tone' : 'all'} className="sh-plain sh-tune-word" /> : (
          <div className="sh-tune-beats grid w-full font-extrabold leading-tight text-ui-ink-strong" style={{ gridTemplateColumns: `repeat(${tunes.length}, minmax(0, 1fr))` }}>
            {syllables.map((part, index) => <span key={index} translate="no">{part}</span>)}
          </div>
        )}
        <WordLine card={card} />
      </div>
    </div>
  );
}
