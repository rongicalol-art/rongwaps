/**
 * Moves a pose like a living mouth: every number follows its target on a critically damped spring (starts soft, arrives
 * soft, never overshoots), and the jaw leads while the tongue and lips follow. Time is the sound's own time, so a slow
 * rate slows everything, air included.
 */
import type { MouthSoundId } from '../data/types';
import { K, POSE_SIZE, toNumbers, type Pose } from './mouthRig';
import { MOUTH_SOUNDS, REST, type AirKind } from './mouthSounds';

interface Part { from: number[]; lag: number; slow: number }
const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

/** Who leads and who follows: `lag` in ms, `slow` stretches the time a part needs to arrive. */
const PARTS: Part[] = [
  { from: [K.jaw], lag: -28, slow: 1.35 },
  { from: [0, 1, 2, 3, 12, 13, K.show, K.tipUp], lag: 0, slow: 1 },
  { from: [4, 5, 14], lag: 8, slow: 1.12 },
  { from: [...range(6, 12), 15, 16, 17], lag: 18, slow: 1.3 },
  { from: [K.up, K.low, K.press, K.tuck], lag: 0, slow: 1.05 },
  { from: [K.round, K.smile], lag: 14, slow: 1.35 },
  { from: [K.nose], lag: 0, slow: 1 },
];

/** How long the mouth rests open after the sound before it closes, and how long closing takes. */
const LINGER = 170;
const SETTLE = 560;
const GLIDE = 380;

interface Move { at: number; idx: number[]; to: number[]; speed: number }
export interface Air { kind: AirKind; at: number; until: number }

export class MouthMotion {
  x = toNumbers(REST);
  time = 0;
  air: Air | null = null;
  private v = new Array<number>(POSE_SIZE).fill(0);
  private goal = this.x.slice();
  private speed = new Array<number>(POSE_SIZE).fill(0.01);
  private moves: Move[] = [];
  private rate = 1;
  private over = 0;

  ready(id: MouthSoundId): void {
    this.begin(1);
    this.plan(0, MOUTH_SOUNDS[id].pose, GLIDE, 30);
  }

  rest(): void {
    this.begin(1);
    this.plan(0, REST, 440, 30);
  }

  say(id: MouthSoundId, rate = 1): void {
    const s = MOUTH_SOUNDS[id];
    this.begin(rate);
    const start = toNumbers(s.pose);
    const first = s.then[0]?.at ?? 70;
    // Called without `ready`: reach the starting position as fast as a mouth can, and let go only once it is there.
    const far = Math.max(...start.map((n, i) => Math.abs(n - this.x[i]) * (i >= K.round ? 8 : 1)));
    const wait = first > 0 && far > 2.5 ? Math.max(0, 85 - first) : 0;
    if (first > 0 || !s.then.length) this.plan(0, s.pose, s.then.length ? Math.max(60, Math.min(150, first + wait)) : 150, 0);
    for (const step of s.then) this.plan(step.at + wait, step.to, step.ms, 1);
    this.air = s.air ? { ...s.air, at: s.air.at + wait } : null;
    this.plan(s.end + LINGER, REST, SETTLE, 1.6);
  }

  /** Straight to the position, for people who asked for less motion. */
  jump(): void {
    for (const m of this.moves) if (m.at <= this.time) this.take(m);
    this.moves = this.moves.filter((m) => m.at > this.time);
    this.x = this.goal.slice();
    this.v.fill(0);
  }

  /** Moves the clock by `real` ms. Returns false when nothing is left to do. */
  step(real: number, still = false): boolean {
    let left = real * this.rate;
    if (still) {
      this.time += left;
      this.jump();
    } else {
      while (left > 0) {
        const next = this.moves[0]?.at ?? Infinity;
        const dt = Math.min(left, Math.max(0, next - this.time));
        this.glide(dt);
        this.time += dt;
        left -= dt;
        while (this.moves[0] && this.moves[0].at <= this.time + 1e-6) this.take(this.moves.shift()!);
      }
    }
    const airEnd = this.air ? this.air.until + 900 : 0;
    if (this.moves.length > 0 || this.time < Math.max(this.over, airEnd)) return true;
    this.jump(); // the last hundredths of a unit
    return false;
  }

  private begin(rate: number): void {
    // Air already on its way finishes its trip; no new air follows it.
    const { air, time } = this;
    this.air = air && air.at <= time ? { ...air, at: air.at - time, until: Math.min(air.until - time, 0) } : null;
    this.time = 0;
    this.rate = rate > 0 ? rate : 1;
    this.moves = [];
    this.over = 0;
  }

  /** `spread` scales how far apart the parts start: 1 in speech, more in a calm glide (then no part starts before `at`). */
  private plan(at: number, pose: Pose, ms: number, spread: number): void {
    const to = toNumbers(pose);
    const calm = spread > 2;
    for (const p of PARTS) {
      const lag = calm ? p.lag + 28 : p.lag * spread;
      const start = Math.max(0, at + lag);
      const time = ms * (calm ? 1 + (p.slow - 1) * 0.5 : p.slow);
      this.moves.push({ at: start, idx: p.from, to: p.from.map((i) => to[i]), speed: 5.2 / time });
      this.over = Math.max(this.over, start + time * 1.7);
    }
    this.moves.sort((a, b) => a.at - b.at);
  }

  private take(m: Move): void {
    m.idx.forEach((i, k) => {
      this.goal[i] = m.to[k];
      this.speed[i] = m.speed;
    });
  }

  private glide(dt: number): void {
    if (dt <= 0) return;
    for (let i = 0; i < POSE_SIZE; i += 1) {
      const w = this.speed[i];
      const a = this.x[i] - this.goal[i];
      const b = this.v[i] + w * a;
      const e = Math.exp(-w * dt);
      this.x[i] = this.goal[i] + (a + b * dt) * e;
      this.v[i] = (this.v[i] - w * b * dt) * e;
    }
  }
}
