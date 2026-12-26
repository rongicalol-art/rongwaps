import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { LottieRefCurrentProps } from 'lottie-react';
import { LottiePlayer } from '../../lib/widgets';
import { loadSurveyBird } from './surveyArt';

/** The bird looks around once (these frames of the celebration) and then sits still. */
const LOOK: [number, number] = [76, 203];
const SITTING_FRAME = 120;
const EASE = [0.16, 1, 0.3, 1] as const;

const BACK_CLOUDS = [[80, 96, 70], [250, 104, 84], [420, 100, 68], [545, 94, 74], [742, 96, 82], [900, 104, 74], [1060, 98, 82], [1230, 100, 78]];
const FRONT_CLOUDS = [[20, 126, 84], [170, 134, 92], [330, 130, 86], [490, 132, 88], [650, 136, 98], [815, 130, 86], [970, 134, 90], [1130, 130, 88], [1280, 132, 86]];
const circles = (list: number[][]) => list.map(([cx, cy, r]) => <circle key={cx} cx={cx} cy={cy} r={r} />);

function Bird() {
  const player = useRef<LottieRefCurrentProps>(null);
  const reduceMotion = useReducedMotion();
  return (
    <LottiePlayer
      loadAnimationData={loadSurveyBird}
      lottieRef={player}
      autoplay={false}
      loop={false}
      // Crops the celebration's canvas to the bird.
      rendererSettings={{ viewBoxSize: '250 478 416 430' }}
      onDOMLoaded={() => {
        if (reduceMotion) { player.current?.goToAndStop(SITTING_FRAME, true); return; }
        player.current?.setSpeed(0.8);
        player.current?.playSegments(LOOK, true);
      }}
    />
  );
}

/** The first and last screen: one quiet picture on top, a few words on the plain page under it, one button. */
export function SurveyPicture({ title, children, note, action }: { title: string; children: ReactNode; note?: string; action: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  // The button that led here is gone (the last answer, Continue): screen readers and the keyboard start at the title.
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  const rise = (step: number) => ({
    initial: reduceMotion ? false as const : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.42, delay: step * 0.06, ease: EASE },
  });
  return (
    <div className="absolute inset-0 flex flex-col">
      <div aria-hidden="true" className="relative min-h-0 flex-1 overflow-hidden bg-survey-sky [--bird:150px] [--sun:226px] tall:[--bird:192px] tall:[--sun:290px]">
        <div className="absolute -bottom-3.5 left-1/2 size-(--sun) -translate-x-1/2 rounded-full bg-survey-sun" />
        <svg viewBox="0 0 1300 92" preserveAspectRatio="xMidYMax slice" className="absolute -bottom-px left-1/2 h-23 w-[max(100%,1300px)] -translate-x-1/2">
          <g className="fill-survey-cloud">{circles(BACK_CLOUDS)}</g>
          <g className="fill-ui-canvas">{circles(FRONT_CLOUDS)}</g>
        </svg>
        <div className="absolute bottom-7.5 left-1/2 w-(--bird) -translate-x-1/2" style={{ aspectRatio: '416 / 430' } as CSSProperties}><Bird /></div>
      </div>
      <div className="shrink-0 px-6 pt-3 text-center tall:min-h-[34%] tall:pt-5.5 md:tall:min-h-50">
        <motion.h1 ref={heading} tabIndex={-1} {...rise(0)} className="mb-2 outline-none text-balance text-[28px] font-black leading-[1.1] text-ui-ink-strong tall:mb-3 tall:text-[32px]">{title}</motion.h1>
        <motion.p {...rise(1)} className="mx-auto mb-2 max-w-85 text-balance text-[17px] font-bold leading-[1.38] text-ui-ink tall:mb-2.5 tall:text-lg tall:leading-[1.42] md:max-w-115">{children}</motion.p>
        {note && <motion.p {...rise(2)} className="text-base font-bold text-ui-muted-strong">{note}</motion.p>}
      </div>
      <motion.div {...rise(3)} className="mx-auto w-full max-w-117 shrink-0 px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 tall:pb-[max(1.5rem,env(safe-area-inset-bottom))]">{action}</motion.div>
    </div>
  );
}
