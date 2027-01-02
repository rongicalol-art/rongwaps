import { forwardRef, useEffect, useId, useImperativeHandle, useRef } from 'react';
import { cn } from '../../../utils/cn';
import type { MouthSoundId } from '../data/types';
import { airDots, airPlume, MAX_DOTS, stillAir } from './mouthAir';
import { MouthMotion } from './mouthMotion';
import { drawMouth, K, NOSE_D, NOSE_OPEN_D, toNumbers, type MouthDrawing } from './mouthRig';
import { REST, type MouthFocus } from './mouthSounds';
import './mouth.css';

export type { MouthFocus } from './mouthSounds';

export interface MouthHandle {
  /** Glide to the position that makes this sound and hold it there, silent. */
  ready(id: MouthSoundId): void;
  /** Run the sound's movement. Call it at the moment its recording starts. rate 1 = real time, 0.5 = half speed. */
  say(id: MouthSoundId, rate?: number): void;
  /** Back to calm rest. */
  rest(): void;
}

interface MouthProps {
  focus?: MouthFocus;
  view?: 'both' | 'side' | 'front';
  className?: string;
}

const CALM = drawMouth(toNumbers(REST));
const FRAME = { both: '0 -22 360 264', side: '0 -22 292 264', front: '226 74 132 132' } as const;
const LABEL = {
  both: 'A mouth from the side, cut open to show the tongue, the teeth and the roof of the mouth. Next to it, the same lips in a mirror.',
  side: 'A mouth from the side, cut open to show the tongue, the teeth and the roof of the mouth.',
  front: 'Lips seen from the front, as in a mirror.',
} as const;

const lessMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Plays a `MouthMotion` onto the picture: one frame loop, direct attribute writes, asleep when nothing moves. */
class MouthPlayer {
  private motion = new MouthMotion();
  private parts = new Map<string, SVGElement>();
  private dots: SVGElement[];
  private frame = 0;
  private last = 0;
  private still = false;

  constructor(svg: SVGSVGElement) {
    svg.querySelectorAll<SVGElement>('[data-mo]').forEach((el) => this.parts.set(el.dataset.mo!, el));
    this.dots = Array.from(svg.querySelectorAll<SVGElement>('.mo-air circle'));
    this.paint();
  }

  run(change: (m: MouthMotion) => void): void {
    change(this.motion);
    cancelAnimationFrame(this.frame);
    this.still = lessMotion();
    this.last = performance.now();
    this.motion.step(0, this.still);
    this.paint();
    this.frame = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
  }

  private tick = (now: number): void => {
    // A late frame catches up in full, so the picture never falls behind the sound.
    const dt = Math.max(0, now - this.last);
    this.last = now;
    const more = this.motion.step(dt, this.still);
    this.paint();
    if (more) this.frame = requestAnimationFrame(this.tick);
  };

  private set(name: string, attr: string, value: string): void {
    this.parts.get(name)?.setAttribute(attr, value);
  }

  private paint(): void {
    const { x, air } = this.motion;
    const time = this.still ? stillAir(air, this.motion.time) : this.motion.time;
    const d = drawMouth(x);
    for (const [name, value] of Object.entries(pathsOf(d))) this.set(name, 'd', value);
    this.set('jaw', 'transform', d.jaw);
    for (const [name, p] of Object.entries(d.parts)) this.set(name, 'transform', `translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})`);
    this.set('dim', 'opacity', Math.max(0, x[K.round] * 2 - 1).toFixed(2));
    this.set('cheeks', 'opacity', Math.max(0, x[K.smile] * 1.3 - 0.3).toFixed(2));
    const nose = Math.max(0, Math.min(1, x[K.nose]));
    this.set('nose', 'opacity', nose.toFixed(2));
    this.set('noseShut', 'opacity', (1 - nose).toFixed(2));
    this.set('air', 'data-kind', air?.kind ?? '');
    this.set('plume', 'd', airPlume(air, time, d.mouthEnd));
    const dots = airDots(air, time, d.mouthEnd, nose);
    this.dots.forEach((el, i) => {
      const dot = dots[i];
      el.setAttribute('r', dot ? Math.max(0, dot.r).toFixed(1) : '0');
      if (!dot) return;
      el.setAttribute('cx', dot.x.toFixed(1));
      el.setAttribute('cy', dot.y.toFixed(1));
    });
  }
}

/** Every path that moves, by the name it has in the picture. */
function pathsOf(d: MouthDrawing) {
  const f = d.front;
  return {
    head: d.head, neck: d.neck, cave: d.cave, roof: d.roof, floor: d.floor, pocket: d.pocket,
    tongue: d.tongue, tongueClip: d.tongue, tongueLine: d.tongue, shine: d.shine,
    upLip: d.upLip, lowLip: d.lowLip, lipShine: d.lipShine,
    fOuter: f.outer, fUpper: f.upper, fHole: f.hole, fHoleClip: f.hole, fHoleLine: f.hole, fLine: f.line,
    fShine: f.lowShine, fTeethUp: f.teethUp, fTeethLow: f.teethLow, fTongue: f.tongue, fTongueBack: f.tongueBack,
    fChin: f.chin, fCheeks: f.cheeks,
  };
}
const START = pathsOf(CALM);

/** A mouth to copy: the side view cut open, and the same lips in a mirror. Plays no sound itself. */
export const Mouth = forwardRef<MouthHandle, MouthProps>(function Mouth({ focus = null, view = 'both', className }, ref) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const player = useRef<MouthPlayer | null>(null);

  useEffect(() => {
    const p = new MouthPlayer(svg.current!);
    player.current = p;
    return () => p.stop();
  }, [view]);

  useImperativeHandle(ref, () => ({
    ready: (sound) => player.current?.run((m) => m.ready(sound)),
    say: (sound, rate) => player.current?.run((m) => m.say(sound, rate)),
    rest: () => player.current?.run((m) => m.rest()),
  }), []);

  const path = (name: keyof typeof START, cls: string) => <path data-mo={name} className={cls} d={START[name]} />;

  return (
    <svg ref={svg} className={cn('mo-svg', className)} viewBox={FRAME[view]} role="img" aria-label={LABEL[view]} data-focus={focus ?? undefined}>
      <defs>
        <radialGradient id={`${id}glow`}>
          <stop offset="0" className="mo-glow-in" />
          <stop offset=".6" className="mo-glow-mid" />
          <stop offset="1" className="mo-glow-out" />
        </radialGradient>
        <clipPath id={`${id}tongue`}>{path('tongueClip', '')}</clipPath>
        <clipPath id={`${id}hole`}>{path('fHoleClip', '')}</clipPath>
        <clipPath id={`${id}head`}><path d="M0 0H244C272 24 282 62 282 104V202A38 38 0 0 1 244 240H0Z" /></clipPath>
        <clipPath id={`${id}noseTop`}><path d="M50 70H240V122H50Z" /></clipPath>
        <clipPath id={`${id}mirror`}><circle r="57" cy="-4" /></clipPath>
        <linearGradient id={`${id}cave`} gradientUnits="userSpaceOnUse" x1="0" y1="192" x2="0" y2="238">
          <stop offset="0" className="mo-cave-stop" />
          <stop offset="1" className="mo-neck-stop" />
        </linearGradient>
        <linearGradient id={`${id}floor`} gradientUnits="userSpaceOnUse" x1="0" y1="202" x2="0" y2="238">
          <stop offset="0" className="mo-floor-stop" />
          <stop offset="1" className="mo-neck-stop" />
        </linearGradient>
        <linearGradient id={`${id}plume`} x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" className="mo-plume-stop" />
          <stop offset=".45" className="mo-plume-stop" />
          <stop offset="1" className="mo-plume-stop" stopOpacity=".3" />
        </linearGradient>
        <linearGradient id={`${id}air`} gradientUnits="userSpaceOnUse" x1="0" y1="106" x2="0" y2="134">
          <stop offset="0" className="mo-air-stop" />
          <stop offset="1" className="mo-air-stop" stopOpacity="0" />
        </linearGradient>
      </defs>

      {view !== 'front' && (
        <g>
          <g clipPath={`url(#${id}head)`}>
            {path('head', 'mo-skin')}
            {path('neck', 'mo-neck')}
            <ellipse className="mo-blush" cx="140" cy="68.5" rx="13" ry="6.4" />
            <path className="mo-eye" d="M102 52Q111 60.5 121 52.6" />
            {/* the inside */}
            <path data-mo="cave" fill={`url(#${id}cave)`} d={START.cave} />
            <path data-mo="noseShut" className="mo-nose" d={NOSE_D} clipPath={`url(#${id}noseTop)`} />
            <path data-mo="nose" fill={`url(#${id}air)`} d={NOSE_OPEN_D} opacity="0" />
            <path className="mo-tooth" d="M88.2 118C88.4 129 86.4 138 83.2 145.8Q81.4 151.6 85.4 152.6Q90.6 153.6 93 149.6C97 143.6 100.2 138 101.2 131L101.2 118Z" />
            {path('roof', 'mo-roof')}
            {path('pocket', 'mo-pocket')}
            <g data-mo="jaw" transform={CALM.jaw}>
              <path className="mo-tooth" d="M96.6 150.6Q95.6 147 92 147Q88.2 147 88 150.6C87.8 158 88 166 88.6 176L100 176C100 166 98.6 157 96.6 150.6Z" />
            </g>
            <path data-mo="floor" fill={`url(#${id}floor)`} d={START.floor} />
            {path('tongue', 'mo-tongue')}
            <g clipPath={`url(#${id}tongue)`}>
              {(['tip', 'middle', 'back'] as const).map((part) => (
                <g key={part} data-mo={part} transform={`translate(${CALM.parts[part].join(' ')})`}>
                  <circle r={part === 'tip' ? 25 : 33} fill={`url(#${id}glow)`} className={`mo-glow mo-glow-${part}`} />
                </g>
              ))}
            </g>
            {path('shine', 'mo-shine')}
            {path('tongueLine', 'mo-tongue-line')}
            {path('upLip', 'mo-lip mo-lip-up')}
            {path('lowLip', 'mo-lip mo-lip-low')}
            {path('lipShine', 'mo-lip-shine')}
          </g>
          {/* hair and ear: enough to be someone, and nothing near the mouth */}
          <path className="mo-hair" d="M77 33C69 15 82 -6 112 -14C152 -24 214 -20 250 8C280 32 288 66 288 104V158C288 172 268 174 259 164C247 150 248 122 240 98C237 88 231 84 222 84C208 84 201 70 199 54C196 37 180 31 160 35C132 41 104 43 77 33Z" />
          <path className="mo-hair-shine" d="M118 2C146 -6 186 -5 214 10" />
          <path className="mo-ear" d="M205 60C205 47 215 42 224 45C234 49 235 62 230 72C226 81 218 87 212 82C207 77 205 70 205 60Z" />
          <path className="mo-crease" d="M212 60C213 52 221 50 225 56C228 62 224 69 219 71" />
          <g data-mo="air" className="mo-air">
            <path data-mo="plume" fill={`url(#${id}plume)`} d="" />
            {Array.from({ length: MAX_DOTS }, (_, i) => <circle key={i} r="0" />)}
          </g>
        </g>
      )}

      {view !== 'side' && (
        <g className="mo-front" transform="translate(292 146)">
          <circle className="mo-mirror" r="62" cy="-4" />
          <g clipPath={`url(#${id}mirror)`}>
            <rect className="mo-face" x="-64" y="-70" width="128" height="128" />
            <path className="mo-face-nose" d="M-13 -36Q-16 -28 -9 -28.6Q-5 -25.6 0 -25.4Q5 -25.6 9 -28.6Q16 -28 13 -36" />
            {path('fChin', 'mo-crease')}
            <g data-mo="cheeks" opacity="0">{path('fCheeks', 'mo-crease')}</g>
            {path('fOuter', 'mo-lip mo-lip-low')}
            {path('fUpper', 'mo-lip mo-lip-up')}
            {path('fHole', 'mo-cave')}
            <g clipPath={`url(#${id}hole)`}>
              {path('fTongueBack', 'mo-tongue-far')}
              {path('fTongue', 'mo-tongue')}
              {path('fTeethLow', 'mo-tooth')}
              {path('fTeethUp', 'mo-tooth')}
              <rect data-mo="dim" className="mo-dim" x="-30" y="-20" width="60" height="50" opacity="0" />
            </g>
            {path('fHoleLine', 'mo-lip-line')}
            {path('fLine', 'mo-lip-line')}
            {path('fShine', 'mo-lip-shine')}
            <path className="mo-glint" d="M-46 -22L-30 -42M-41 -14L-35 -21.5" />
          </g>
        </g>
      )}
    </svg>
  );
});
