import { useEffect, useId, useRef, useState } from 'react';
import { useChineseLang } from '../../../hooks/useChineseLang';
import { loadHanziCharacterData } from '../../../services/contentAssetService';
import { cn } from '../../../utils/cn';
import type { FullCard } from '../data/card';

interface Strokes { strokes: string[]; medians: number[][][] }

/** A character made of its strokes: written one after the other, or with one part lit up. */
export function CharacterFigure({ card }: { card: FullCard }) {
  const chineseLang = useChineseLang();
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [data, setData] = useState<{ hanzi: string; strokes: Strokes | null } | null>(null);
  useEffect(() => {
    let isCurrent = true;
    loadHanziCharacterData(card.hanzi)
      .then((strokes) => { if (isCurrent) setData({ hanzi: card.hanzi, strokes: strokes as Strokes }); })
      .catch(() => { if (isCurrent) setData({ hanzi: card.hanzi, strokes: null }); });
    return () => { isCurrent = false; };
  }, [card.hanzi]);
  const shown = data?.hanzi === card.hanzi ? data : null;
  const { part } = card;

  useEffect(() => {
    if (!shown?.strokes || part || matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const pens = [...svg.current?.querySelectorAll('[data-pen]') ?? []];
    const each = Math.min(420, 3600 / pens.length);
    const written = pens.map((pen, index) => pen.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { delay: 250 + index * each, duration: each * 0.85, easing: 'ease-in-out', fill: 'backwards' }));
    return () => written.forEach((animation) => animation.cancel());
  }, [part, shown]);

  return (
    <div className="flex flex-col items-center text-center">
      <span translate="no" className="sh-reading font-extrabold leading-tight text-ui-ink-strong">{card.pinyin}</span>
      <div className="sh-character flex items-center justify-center">
        {shown?.strokes ? (
          <svg ref={svg} viewBox="0 0 1024 1024" role="img" aria-label={card.hanzi} className="size-full">
            <g transform="translate(0 900) scale(1 -1)">
              {shown.strokes.strokes.map((outline, index) => {
                const isLit = part !== undefined && index >= part[0] && index < part[1];
                return (
                  <g key={index}>
                    <clipPath id={`${id}-${index}`}><path d={outline} /></clipPath>
                    {part ? <path d={outline} fill="currentColor" className={cn('sh-part', isLit ? 'text-brand-primary' : 'text-ui-ink-strong')} /> : (
                      <>
                        <path d={outline} fill="currentColor" className="text-ui-divider" />
                        <polyline data-pen clipPath={`url(#${id}-${index})`} points={shown.strokes!.medians[index].map((point) => point.join(',')).join(' ')} pathLength={1} strokeDasharray="1 2" fill="none" stroke="currentColor" strokeWidth={170} strokeLinecap="round" strokeLinejoin="round" className="text-ui-ink-strong" />
                      </>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        ) : shown && <span lang={chineseLang} className="sh-hanzi font-chinese font-bold leading-none text-ui-ink-strong">{card.hanzi}</span>}
      </div>
      <span className="sh-meaning font-bold text-ui-muted-strong">{card.meaning}</span>
    </div>
  );
}
