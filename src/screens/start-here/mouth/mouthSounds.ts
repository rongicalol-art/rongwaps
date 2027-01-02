/** The 29 sounds: which recording plays, what the mouth does, and when, in milliseconds inside that recording. */
import type { MouthSoundId } from '../data/types';
import type { Pose } from './mouthRig';

export type MouthFocus = 'tip' | 'middle' | 'back' | 'lips' | null;
export type AirKind = 'puff' | 'breath' | 'stream' | 'soft' | 'nose';

export interface MouthSound {
  /** Recording key. */
  au: string;
  /** The part of the mouth to light up. */
  focus: MouthFocus;
  /** The position that makes this sound. */
  pose: Pose;
  /** What follows inside the recording: the moment the mouth starts to move, where to, and how long it takes. */
  then: Array<{ at: number; to: Pose; ms: number }>;
  air?: { kind: AirKind; at: number; until: number };
  /** The sound is over. */
  end: number;
}

// Vowels
const A: Pose = { tongue: 'a', jaw: 20, up: 4, low: 21 };
const O: Pose = { tongue: 'o', jaw: 11, up: 4.4, low: 13, round: 0.74 };
const E: Pose = { tongue: 'e', jaw: 7, up: 3, low: 10, smile: 0.12, show: 0.12 };
const I: Pose = { tongue: 'i', jaw: 1.6, up: 4, low: 6.4, smile: 1, show: 0.5 };
const U: Pose = { tongue: 'u', jaw: 5, up: 3.2, low: 7, round: 1 };
const YU: Pose = { ...I, jaw: 3, up: 3, low: 6, round: 1, smile: 0, show: 0 };
/** The i in zhi chi shi ri: the tongue stays where it was. */
const RI: Pose = { tongue: 'liftedGap', jaw: 3, up: 4, low: 8, smile: 0.15 };

// Where the consonants start
const LIPS: Pose = { tongue: 'rest', jaw: 1, up: 0, low: 0, press: 1 };
const RIDGE: Pose = { tongue: 'ridge', jaw: 8, up: 4, low: 12, show: 1, tipUp: 1 };
const TEETH: Pose = { tongue: 'teeth', jaw: 1.6, up: 4, low: 6.4, smile: 0.45, show: 0.5 };
const LIFTED: Pose = { tongue: 'lifted', jaw: 2, up: 4, low: 7, round: 0.15 };
const MIDDLE: Pose = { tongue: 'middle', jaw: 1.6, up: 4, low: 6.4, smile: 1, show: 0.4 };
const BACK: Pose = { tongue: 'back', jaw: 6, up: 3, low: 9.5, smile: 0.1, show: 0.1 };

export const REST: Pose = { tongue: 'rest', jaw: 0, up: 0, low: 0, smile: 0.16 };

const nose = (p: Pose): Pose => ({ ...p, nose: 1 });
/** Opens into a vowel: quick after a stop, a little softer after a flowing sound. */
const stop = (at: number, to: Pose) => [{ at, to, ms: 115 }];
/** m and n: the mouth opens first and the nose closes a little later, as in real speech. */
const hum = (at: number) => [{ at, to: nose(A), ms: 115 }, { at: at + 420, to: A, ms: 180 }];
const flow = (at: number, to: Pose) => [{ at: at - 45, to, ms: 150 }];

export const MOUTH_SOUNDS: Record<MouthSoundId, MouthSound> = {
  b: { au: 'ba1', focus: 'lips', pose: LIPS, then: stop(38, A), air: { kind: 'breath', at: 38, until: 60 }, end: 650 },
  p: { au: 'pa1', focus: 'lips', pose: LIPS, then: stop(38, A), air: { kind: 'puff', at: 38, until: 130 }, end: 600 },
  m: { au: 'ma1', focus: 'lips', pose: nose(LIPS), then: hum(118), air: { kind: 'nose', at: 0, until: 220 }, end: 605 },
  f: { au: 'fa1', focus: 'lips', pose: { tongue: 'rest', jaw: 6.5, up: 7, low: 3.6, tuck: 1 }, then: flow(275, A), air: { kind: 'stream', at: 20, until: 270 }, end: 700 },
  d: { au: 'da1', focus: 'tip', pose: RIDGE, then: stop(38, A), air: { kind: 'breath', at: 38, until: 60 }, end: 625 },
  t: { au: 'ta1', focus: 'tip', pose: RIDGE, then: stop(38, A), air: { kind: 'puff', at: 38, until: 140 }, end: 540 },
  n: { au: 'na4', focus: 'tip', pose: nose(RIDGE), then: hum(122), air: { kind: 'nose', at: 0, until: 220 }, end: 385 },
  l: { au: 'la4', focus: 'tip', pose: RIDGE, then: stop(112, A), air: { kind: 'soft', at: 10, until: 200 }, end: 305 },
  g: { au: 'ge1', focus: 'back', pose: BACK, then: stop(85, E), air: { kind: 'breath', at: 85, until: 105 }, end: 595 },
  k: { au: 'ke1', focus: 'back', pose: BACK, then: stop(76, E), air: { kind: 'puff', at: 76, until: 180 }, end: 710 },
  h: { au: 'he1', focus: 'back', pose: { ...BACK, tongue: 'backGap' }, then: flow(160, E), air: { kind: 'stream', at: 20, until: 160 }, end: 695 },
  z: { au: 'zai4', focus: 'tip', pose: TEETH, then: [{ at: 62, to: { ...TEETH, tongue: 'teethGap' }, ms: 70 }, { at: 165, to: { ...A, jaw: 18, low: 19 }, ms: 150 }, { at: 305, to: { ...I, smile: 0.7, jaw: 4, low: 8 }, ms: 260 }], air: { kind: 'breath', at: 66, until: 95 }, end: 525 },
  c: { au: 'cai4', focus: 'tip', pose: TEETH, then: [{ at: 84, to: { ...TEETH, tongue: 'teethGap' }, ms: 70 }, { at: 300, to: { ...A, jaw: 18, low: 19 }, ms: 160 }, { at: 500, to: { ...I, smile: 0.7, jaw: 4, low: 8 }, ms: 320 }], air: { kind: 'puff', at: 86, until: 335 }, end: 795 },
  s: { au: 'san1', focus: 'tip', pose: { ...TEETH, tongue: 'teethGap' }, then: [...flow(315, { ...A, jaw: 18, low: 19 }), { at: 440, to: nose(RIDGE), ms: 150 }], air: { kind: 'stream', at: 20, until: 305 }, end: 1000 },
  zh: { au: 'zhi1', focus: 'tip', pose: LIFTED, then: [{ at: 76, to: RI, ms: 90 }], air: { kind: 'breath', at: 80, until: 110 }, end: 660 },
  ch: { au: 'chi1', focus: 'tip', pose: LIFTED, then: [{ at: 50, to: RI, ms: 90 }], air: { kind: 'puff', at: 52, until: 265 }, end: 695 },
  sh: { au: 'shi1', focus: 'tip', pose: { ...LIFTED, tongue: 'liftedGap' }, then: flow(375, RI), air: { kind: 'stream', at: 40, until: 370 }, end: 780 },
  r: { au: 'ri4', focus: 'tip', pose: { ...LIFTED, tongue: 'liftedGap' }, then: flow(140, RI), air: { kind: 'soft', at: 30, until: 300 }, end: 445 },
  j: { au: 'ji1', focus: 'middle', pose: MIDDLE, then: [{ at: 86, to: { ...MIDDLE, tongue: 'middleGap' }, ms: 80 }, { at: 185, to: I, ms: 130 }], air: { kind: 'breath', at: 90, until: 120 }, end: 980 },
  q: { au: 'qi1', focus: 'middle', pose: MIDDLE, then: [{ at: 74, to: { ...MIDDLE, tongue: 'middleGap' }, ms: 80 }, { at: 245, to: I, ms: 130 }], air: { kind: 'puff', at: 76, until: 280 }, end: 770 },
  x: { au: 'xi1', focus: 'middle', pose: { ...MIDDLE, tongue: 'middleGap' }, then: flow(325, I), air: { kind: 'stream', at: 20, until: 315 }, end: 640 },
  a: { au: 'a1', focus: 'middle', pose: A, then: [], end: 575 },
  o: { au: 'o1', focus: 'lips', pose: O, then: [], end: 950 },
  e: { au: 'e_hungry', focus: 'back', pose: E, then: [], end: 545 },
  i: { au: 'yi1', focus: 'middle', pose: I, then: [], end: 965 },
  u: { au: 'wu1', focus: 'lips', pose: U, then: [], end: 980 },
  ü: { au: 'yu1', focus: 'lips', pose: YU, then: [], end: 995 },
  '-n': { au: 'an1', focus: 'tip', pose: nose(RIDGE), then: [{ at: 0, to: A, ms: 95 }, { at: 225, to: nose(RIDGE), ms: 150 }], air: { kind: 'nose', at: 330, until: 1120 }, end: 1135 },
  '-ng': { au: 'ang1', focus: 'back', pose: nose({ ...BACK, jaw: 12, low: 15 }), then: [{ at: 0, to: A, ms: 95 }, { at: 290, to: nose({ ...BACK, jaw: 12, low: 15 }), ms: 160 }], air: { kind: 'nose', at: 400, until: 960 }, end: 980 },
};
