import { motion } from 'motion/react';

export interface GaugeSegment {
  /** Share of the ring, 0-1. Segments follow each other clockwise from the top. */
  ratio: number;
  className: string;
}

export interface ScoreGaugeProps {
  displayPct: number;
  animatedPct: number;
  label: string;
  segments: GaugeSegment[];
  reduceMotion: boolean | null;
}

const RADIUS = 56;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ScoreGauge({ displayPct, animatedPct, label, segments, reduceMotion }: ScoreGaugeProps) {
  // Two segments side by side get a small gap so their round caps don't touch.
  const segmentGap = segments.length > 1 ? 5 : 0;
  const starts = segments.map((_, index) =>
    segments.slice(0, index).reduce((sum, segment) => sum + segment.ratio, 0),
  );

  return (
    <div className="relative my-5 flex items-center justify-center">
      <svg
        width="148"
        height="148"
        viewBox="0 0 148 148"
        className="overflow-visible"
        aria-label={`Score: ${displayPct}%`}
        role="img"
      >
        {/* Soft inner canvas disc */}
        <circle cx="74" cy="74" r={RADIUS - 6} className="fill-ui-canvas/50" />

        {/* Background track circle */}
        <circle
          cx="74"
          cy="74"
          r={RADIUS}
          fill="none"
          strokeWidth="11"
          className="stroke-ui-border/40"
        />

        {segments.map((segment, index) => (
          <motion.circle
            key={index}
            cx="74"
            cy="74"
            r={RADIUS}
            fill="none"
            strokeWidth="11"
            strokeLinecap="round"
            className={segment.className}
            strokeDasharray={`${Math.max(0, segment.ratio * CIRCUMFERENCE - segmentGap)} ${CIRCUMFERENCE}`}
            initial={{ strokeDashoffset: CIRCUMFERENCE }}
            animate={{ strokeDashoffset: 0 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { duration: 0.85, delay: 0.1 * (index + 1), ease: [0.16, 1, 0.3, 1] }
            }
            transform={`rotate(${-90 + starts[index] * 360} 74 74)`}
          />
        ))}
      </svg>

      {/* Inside the pie: animated percentage + small label */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none pointer-events-none">
        <span className="text-3xl sm:text-4xl font-black tracking-tight text-ui-ink-strong leading-none">
          {animatedPct}%
        </span>
        <span className="mt-1 text-[10px] font-black uppercase tracking-wider text-ui-muted-strong">
          {label}
        </span>
      </div>
    </div>
  );
}
