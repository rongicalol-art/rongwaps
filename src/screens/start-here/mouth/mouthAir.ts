/**
 * The breath. It always starts at the lips (or in the throat, for the nose) and moves outwards:
 * a puff is a cloud, almost no air is one small dot, a steady sound is one soft plume, the nose has dots running through it.
 */
import { closed, NOSE_FLOW, type Pt } from './mouthRig';
import type { Air } from './mouthMotion';

export interface Dot { x: number; y: number; r: number }
export const MAX_DOTS = 8;

const out = (u: number) => 1 - (1 - u) ** 3;
const clamp = (u: number) => Math.max(0, Math.min(1, u));
/** Grows fast, stays, shrinks away. */
const life = (u: number, grow: number, fade: number) => (u <= 0 || u >= 1 ? 0 : Math.min(1, out(clamp(u / grow)), 1 - clamp((u - fade) / (1 - fade)) ** 1.6));

/** A puff: one cloud made of these lumps. x = how far out, y = up or down, r = size, d = starts later. */
const LUMPS = [
  { x: 27, y: 0, r: 12.5, d: 0 },
  { x: 38, y: -7, r: 9.5, d: 0.02 },
  { x: 38.5, y: 7.5, r: 9, d: 0.03 },
  { x: 20, y: -9, r: 7.6, d: 0.05 },
  { x: 19, y: 8.6, r: 7.2, d: 0.07 },
  { x: 46, y: 0.6, r: 7.4, d: 0.04 },
  { x: 11, y: 0.4, r: 6.2, d: 0.09 },
];

function along(path: Pt[], u: number): Pt {
  const f = clamp(u) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(f));
  return [path[i][0] + (path[i + 1][0] - path[i][0]) * (f - i), path[i][1] + (path[i + 1][1] - path[i][1]) * (f - i)];
}

/** Ages (0..1) of the lumps alive now, when one is born every `every` ms and lives `lives` ms. */
function born(t: number, hold: number, every: number, lives: number): number[] {
  const ages: number[] = [];
  for (let i = Math.floor(Math.min(t, hold) / every); i >= 0 && ages.length < MAX_DOTS; i -= 1) {
    const u = (t - i * every) / lives;
    if (u >= 1) break;
    if (u > 0) ages.push(u);
  }
  return ages;
}

/** `nose` is how far the nose is open: its dots shrink away as it closes. */
export function airDots(air: Air | null, time: number, from: Pt, nose: number): Dot[] {
  if (!air || time < air.at) return [];
  const t = time - air.at;
  const hold = air.until - air.at;
  const dots: Dot[] = [];
  if (air.kind === 'puff') {
    const total = 620 + hold * 0.6;
    for (const l of LUMPS) {
      const u = (t / total - l.d) / (1 - l.d);
      const go = out(clamp(u * 3)) * 0.84 + clamp(u) * 0.28;
      dots.push({ x: from[0] - l.x * go, y: from[1] + l.y * go, r: l.r * life(u, 130 / total, 0.42 + l.x / 160) });
    }
  } else if (air.kind === 'breath') {
    const u = t / 320;
    dots.push({ x: from[0] - 1 - 9 * out(clamp(u)), y: from[1], r: 3.1 * life(u, 0.25, 0.4) });
  } else if (air.kind === 'nose') {
    for (const u of born(t, hold, 105, 620)) {
      const [x, y] = along(NOSE_FLOW, u);
      dots.push({ x, y, r: 3.5 * life(u, 0.2, 0.74) * nose });
    }
  }
  return dots;
}

/** For people who asked for less motion: the air appears whole, stays, and is gone. */
const WHOLE: Record<Air['kind'], number> = { puff: 260, breath: 120, stream: 230, soft: 190, nose: 420 };
export function stillAir(air: Air | null, time: number): number {
  if (!air || time < air.at || time > air.until + 450) return -1;
  return air.at + WHOLE[air.kind];
}

/** The plume of f s sh x h (and a smaller one for r and l). It grows out of the lips, ripples outwards, then lets go and leaves. */
export function airPlume(air: Air | null, time: number, from: Pt): string {
  if (!air || (air.kind !== 'stream' && air.kind !== 'soft')) return '';
  const t = time - air.at;
  const gone = (time - air.until) / 420;
  if (t <= 0 || gone >= 1) return '';
  const size = air.kind === 'stream' ? 1 : 0.68;
  const reach = 46 * size;
  const head = reach * out(clamp(t / 230)) + 7 * clamp(gone);
  const tail = (reach + 4) * clamp(gone) ** 1.5;
  const thin = 1 - clamp(gone) ** 2.2;
  const up: Pt[] = [];
  const down: Pt[] = [];
  const n = 9;
  for (let i = 0; i <= n; i += 1) {
    const u = i / n;
    const s = tail + (head - tail) * u;
    const f = clamp(s / reach);
    const ripple = Math.sin(s * 0.3 - t * 0.026) * 1.1 * f;
    const sway = Math.sin(s * 0.11 - t * 0.011) * 1.3 * f;
    const half = Math.max(0.3, (1.5 + 6 * f ** 0.85 + ripple) * size * thin * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (u - 0.7) / 0.3) ** 2)));
    up.push([from[0] - s, from[1] + sway - half]);
    down.unshift([from[0] - s, from[1] + sway + half]);
  }
  return closed([...up, ...down]);
}
