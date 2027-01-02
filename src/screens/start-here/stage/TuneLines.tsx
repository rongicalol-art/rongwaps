import { useEffect, useRef } from 'react';
import { cn } from '../../../utils/cn';
import type { Tune } from '../data/types';
import { tuneLine } from './tunes';

/** A tune small enough for a key or an answer. */
export function TuneIcon({ tunes, className }: { tunes: readonly Tune[]; className?: string }) {
  return (
    <svg viewBox={`0 0 ${tunes.length * 108} 100`} fill="none" aria-hidden className={cn('sh-tone h-7 overflow-visible', className)} style={{ aspectRatio: `${tunes.length * 1.5}` }} preserveAspectRatio="none">
      {tunes.map((tune, index) => (
        <path key={index} transform={`translate(${index * 108 + 4} 0)`} d={tuneLine(tune, tunes[index - 1])} stroke="currentColor" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

interface TuneLinesProps {
  tunes: readonly Tune[];
  /** When each beat is spoken, ms from the start of the recording. */
  beats?: ReadonlyArray<readonly [number, number]>;
  /** Goes up each time the recording starts: the line is then drawn along with the voice. */
  heard: number;
  className?: string;
}

/** How wide one beat is drawn: a single tone has room to be seen, three beats still fit a phone. */
const BEAT_WIDTH = [0, 210, 160, 118, 92];
const GAP = 14;
const stretched = (line: string, by: number) => line.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x: string, y: string) => `${Math.round(Number(x) * by)} ${y}`);

/** The voice as a line on four quiet levels. It is always there in full; while the recording plays it is drawn again. */
export function TuneLines({ tunes, beats, heard, className }: TuneLinesProps) {
  const svg = useRef<SVGSVGElement>(null);
  const width = BEAT_WIDTH[Math.min(tunes.length, 4)];
  const full = tunes.length * (width + GAP);
  useEffect(() => {
    const lines = svg.current?.querySelectorAll<SVGPathElement>('[data-voice]');
    if (!heard || !lines || !beats || matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const running = [...lines].map((line, index) => {
      const [start, end] = beats[index] ?? [0, 400];
      return line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { delay: start, duration: end - start, easing: 'linear', fill: 'backwards' });
    });
    return () => running.forEach((animation) => animation.cancel());
  }, [beats, heard]);
  return (
    <svg ref={svg} viewBox={`0 -6 ${full} 112`} fill="none" aria-hidden className={cn('sh-tone overflow-visible', className)}>
      {[10, 37, 64, 91].map((level) => <line key={level} x1="0" x2={full} y1={level} y2={level} className="stroke-ui-divider" strokeWidth={1.5} />)}
      {tunes.map((tune, index) => {
        const line = stretched(tuneLine(tune, tunes[index - 1]), width / 100);
        return (
          <g key={index} transform={`translate(${index * (width + GAP) + GAP / 2} 0)`} stroke="currentColor" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round">
            <path d={line} opacity={0.18} />
            {/* The gap is longer than the line, so at the start not even its round end shows. */}
            <g data-line className="[transform-box:fill-box] origin-center"><path data-voice d={line} pathLength={1} strokeDasharray="1 1.2" /></g>
          </g>
        );
      })}
    </svg>
  );
}
