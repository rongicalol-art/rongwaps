/**
 * The mouth as numbers. A pose is a flat list of numbers, so moving between two poses is moving each number; `drawMouth`
 * turns the list into the paths of both views (the side cut-away and the lips in the mirror).
 * Units are the units of the picture (360 x 232). Times and sounds live in `mouthSounds.ts`.
 */

export type Pt = [number, number];

/** What a pose says. Lips and jaw in picture units or 0..1; the tongue is a centre line from tip to root. */
export interface Pose {
  tongue: TongueId;
  /** How far the bottom teeth have dropped. */
  jaw: number;
  /** Upper lip lifted, lower lip lowered. Both 0 = lips touch. */
  up: number;
  low: number;
  round?: number;
  smile?: number;
  /** Lower lip under the top teeth (f). */
  tuck?: number;
  /** Lips pressed together (b p m). */
  press?: number;
  /** Soft flap at the back of the roof hangs down: the nose is open. */
  nose?: number;
  /** In the mirror: how high the tongue shows, and whether its tip points up. */
  show?: number;
  tipUp?: number;
}

export type TongueId =
  | 'rest' | 'a' | 'e' | 'i' | 'u' | 'o'
  | 'ridge' | 'teeth' | 'teethGap' | 'lifted' | 'liftedGap' | 'middle' | 'middleGap' | 'back' | 'backGap';

interface Tongue {
  at: [Pt, Pt, Pt, Pt, Pt, Pt];
  half?: [number, number, number, number, number, number];
}

const HALF: Tongue['half'] = [8, 11.4, 16, 20, 21.6, 18.4];

const TONGUES: Record<TongueId, Tongue> = {
  rest: { at: [[108.4, 153], [122, 146], [143, 138.5], [166, 139.5], [184, 151], [190, 166]] },
  a: { at: [[114.5, 175], [127, 169.4], [145, 164], [168, 161], [186, 168], [192, 181]] },
  e: { at: [[111, 165], [125, 158], [146, 149], [168, 143.5], [186, 153], [192, 168]] },
  i: { at: [[107, 161], [118, 147.6], [137, 133.6], [159, 136], [178, 149], [186, 165]] },
  u: { at: [[117, 167], [131, 160], [151, 148.5], [171, 138.5], [188, 149], [194, 165]] },
  o: { at: [[116, 171], [130, 164], [151, 154.5], [171, 146.5], [188, 155.5], [194, 170]] },
  ridge: { at: [[109.4, 140.4], [124, 144], [144, 146], [166, 146], [184, 156], [191, 171]] },
  teeth: { at: [[103, 149.6], [118, 147], [141, 142.5], [165, 142.5], [184, 153], [190, 168]] },
  teethGap: { at: [[105, 152.6], [118, 149.4], [141, 143.4], [165, 142.5], [184, 153], [190, 168]] },
  lifted: { at: [[121.5, 130.4], [133, 136.8], [149, 143.6], [168, 145.5], [185, 155.5], [192, 170]] },
  liftedGap: { at: [[121.5, 134.6], [133, 139.8], [149, 145], [168, 145.5], [185, 155.5], [192, 170]] },
  middle: { at: [[106.4, 162.5], [115.5, 145], [133.5, 128.5], [156, 133], [177, 149], [186, 165]] },
  middleGap: { at: [[106.4, 163], [115.8, 148.8], [133.5, 133.2], [156, 135], [177, 150], [186, 165]] },
  back: { at: [[114, 167], [129, 159.4], [150, 146], [172.4, 131.4], [190.4, 143.4], [196, 161]] },
  backGap: { at: [[113, 167], [128, 160], [149.6, 148.4], [172, 135], [190, 147], [196, 164]] },
};

/** Order of the numbers in a pose list. 0-11 tongue centre line, 12-17 its half widths, then these. */
export const K = { jaw: 18, up: 19, low: 20, round: 21, smile: 22, tuck: 23, press: 24, nose: 25, show: 26, tipUp: 27 } as const;
export const POSE_SIZE = 28;

export function toNumbers(p: Pose): number[] {
  const t = TONGUES[p.tongue];
  return [
    ...t.at.flat(), ...(t.half ?? HALF)!,
    p.jaw, p.up, p.low, p.round ?? 0, p.smile ?? 0, p.tuck ?? 0, p.press ?? 0, p.nose ?? 0, p.show ?? 0, p.tipUp ?? 0,
  ];
}

// ---------------------------------------------------------------- small geometry

const n1 = (n: number) => (Math.round(n * 10) / 10).toString();
const pt = (p: Pt) => `${n1(p[0])} ${n1(p[1])}`;
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const mixPt = (a: Pt, b: Pt, u: number): Pt => [mix(a[0], b[0], u), mix(a[1], b[1], u)];

/** A smooth curve through the points (Catmull-Rom as cubic Béziers), without the starting `M`. */
function through(pts: Pt[], closed = false, k = 1 / 6): string {
  const n = pts.length;
  const at = (i: number) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = '';
  for (let i = 0; i < (closed ? n : n - 1); i += 1) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${n1(b[0] + (c[0] - a[0]) * k)} ${n1(b[1] + (c[1] - a[1]) * k)} ${n1(c[0] - (e[0] - b[0]) * k)} ${n1(c[1] - (e[1] - b[1]) * k)} ${pt(c)}`;
  }
  return d;
}
const open = (pts: Pt[]) => `M${pt(pts[0])}${through(pts)}`;
export const closed = (pts: Pt[]) => `M${pt(pts[0])}${through(pts, true)}Z`;

const HINGE: Pt = [262, 104];
function swing(p: Pt, rad: number): Pt {
  const x = p[0] - HINGE[0];
  const y = p[1] - HINGE[1];
  const c = Math.cos(-rad);
  const s = Math.sin(-rad);
  return [HINGE[0] + x * c - y * s, HINGE[1] + x * s + y * c];
}
/** Jaw angle for a drop of the bottom teeth. */
const jawAngle = (jaw: number) => jaw / 170;

// ---------------------------------------------------------------- the tongue

const SEG = 6;
interface Spine { c: Pt[]; w: number[]; n: Pt[] }

function spine(v: number[]): Spine {
  const P = (i: number): Pt => {
    if (i < 0) return [2 * v[0] - v[2], 2 * v[1] - v[3]];
    if (i > 5) return [2 * v[10] - v[8], 2 * v[11] - v[9]];
    return [v[i * 2], v[i * 2 + 1]];
  };
  const W = (i: number) => v[12 + Math.max(0, Math.min(5, i))];
  const cr = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const c: Pt[] = [];
  const w: number[] = [];
  for (let i = 0; i < 5; i += 1) {
    const [a, b, e, f] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    for (let j = 0; j < SEG; j += 1) {
      const t = j / SEG;
      c.push([cr(a[0], b[0], e[0], f[0], t), cr(a[1], b[1], e[1], f[1], t)]);
      w.push(cr(W(i - 1), W(i), W(i + 1), W(i + 2), t));
    }
  }
  c.push(P(5));
  w.push(W(5));
  const n = c.map((_, i): Pt => {
    const a = c[Math.max(0, i - 1)];
    const b = c[Math.min(c.length - 1, i + 1)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / d, -(b[0] - a[0]) / d];
  });
  return { c, w, n };
}

const side = (s: Spine, i: number, k: number): Pt => [s.c[i][0] + s.n[i][0] * s.w[i] * k, s.c[i][1] + s.n[i][1] * s.w[i] * k];

/** A half circle around one end, so the tip is always soft and round. */
function cap(s: Spine, i: number, from: 1 | -1, squash = 1): Pt[] {
  const [nx, ny] = s.n[i];
  const [dx, dy] = i === 0 ? [ny, -nx] : [-ny, nx]; // outwards, along the centre line
  return [0.75, 0.5, 0.25].map((q): Pt => {
    const a = Math.PI * q;
    const across = Math.cos(a) * -from;
    const out = Math.sin(a) * squash;
    return [s.c[i][0] + (nx * across + dx * out) * s.w[i], s.c[i][1] + (ny * across + dy * out) * s.w[i]];
  });
}

/** Evens out a line in place, between two of its points. */
function ease(line: Pt[], from: number, to: number, rounds: number): void {
  for (let r = 0; r < rounds; r += 1) {
    for (let i = from; i < to; i += 1) line[i] = mixPt(line[i], mixPt(line[i - 1], line[i + 1], 0.5), 0.5);
  }
}

export function tongueOutline(v: number[]): Pt[] {
  const s = spine(v);
  const last = s.c.length - 1;
  const top: Pt[] = [];
  const under: Pt[] = [];
  for (let i = 0; i <= last; i += 2) {
    top.push(side(s, i, 1));
    under.unshift(side(s, i, -1));
  }
  // Where the tongue bends down, the inside of the bend is eased so it never creases.
  ease(under, 1, under.length - 3, 30);
  return [...top, ...cap(s, last, 1, 0.9), ...under, ...cap(s, 0, -1)];
}

// ---------------------------------------------------------------- the side view

/** Roof of the mouth, from the back of the top tooth to where the soft part begins. */
export const ROOF: Pt[] = [[87.8, 126.6], [91.6, 130], [98, 130.8], [104, 133.4], [109, 131.8], [113.6, 125.8], [120.2, 118.6], [131, 112.6], [146, 109.2], [162, 108.8], [176, 111]];
const ROOF_TOP: Pt[] = [[176, 99.6], [160, 98.8], [140, 98.6], [120, 99.6], [104, 102.8], [94.6, 107.6], [89.2, 116.6]];

const VEL_UP: Pt[] = [[189, 114.4], [201, 119.8], [211, 127], [221, 129.6], [225, 122], [213, 109], [195, 101]];
const VEL_DOWN: Pt[] = [[186, 117.8], [193, 128], [196.4, 139.6], [201.4, 144], [206.6, 140], [205.6, 123], [194.4, 106.4]];

/** The quiet passage above the roof, from the nostril to the throat. */
export const NOSE_D = 'M60.6 101C64 95.2 74 90 86 87.4C102 84 124 82.8 152 82.8C183 82.8 205 84 214.6 91C221.6 96.6 224 108 224.4 134L206 134C206 112 197 101 178 99.8C156 98.8 128 98.8 112 100.8C100 102.4 90 104.6 81 105C74 105.2 66.4 105.6 62.2 104.6Q59.8 103.4 60.6 101Z';
/** The same passage while the nose is open: it runs on behind the soft flap, down to the throat. */
export const NOSE_OPEN_D = NOSE_D.replace('L206 134C206 112 197 101 178 99.8', 'L199 138C199 120 192 108 178 103');
/** Where the breath runs inside the nose, from the throat to the nostril. */
export const NOSE_FLOW: Pt[] = [[215.6, 128], [212.4, 106], [196, 93], [162, 90.8], [130, 91.2], [103, 93.6], [84, 97], [69, 101]];

export interface MouthDrawing {
  head: string; neck: string;
  cave: string; roof: string; floor: string; pocket: string;
  tongue: string; shine: string;
  upLip: string; lowLip: string; lipShine: string;
  jaw: string;
  /** Middles of the three parts of the tongue, for the light. */
  parts: { tip: Pt; middle: Pt; back: Pt };
  /** Where air leaves the lips. */
  mouthEnd: Pt;
  front: FrontDrawing;
}

export function drawMouth(v: number[]): MouthDrawing {
  const jaw = v[K.jaw];
  const rad = jawAngle(jaw);
  const J = (p: Pt) => swing(p, rad);
  const { up, low, round, smile, tuck, press } = lips(v);

  // Lips. `uf` and `lf` push them forwards (to the left); `thin` flattens them.
  const uf = 7.5 * round - 2.4 * smile - 1.2 * press;
  const lf = 7 * round - 2.2 * smile - 1.2 * press - 15 * tuck;
  const tu = 3.2 * smile + 2.6 * press - 1.2 * round;
  const tl = 2.6 * smile + 2.6 * press - 1 * round + 1.5 * tuck;
  const uy = -up;
  const upLip: Pt[] = [
    [67 - 0.72 * uf, 125.6 + 0.86 * uy + tu],
    [61.6 - uf, 132.6 + uy + 0.7 * tu],
    [60.2 - uf, 139.4 + uy + 0.2 * tu],
    [63.6 - uf, 145.6 + uy],
    [70.4 - 0.9 * uf, 148.2 + uy],
    [77.4 - 0.6 * uf, 146.6 + uy],
    [78.6 - 0.5 * uf, 140.6 + 0.97 * uy + 0.3 * tu],
    [73.4 - 0.6 * uf, 131.6 + 0.92 * uy + 0.7 * tu],
  ];
  const back = 0.14 * low;
  const lowLip: Pt[] = [
    [78.6 - 0.8 * lf + back, 150.8 + low],
    [71.8 - 0.9 * lf + back, 148.2 + low - 0.6 * tuck],
    [65 - lf + back, 150 + low - 1.4 * tuck],
    [61.2 - lf + back, 155.4 + low - 0.3 * tl],
    [62.6 - 0.95 * lf + back, 161.8 + low - 0.8 * tl],
    [68 - 0.75 * lf + back, 167.2 + low - tl],
    [74.6 - 0.7 * lf + back, 165 + low - 0.9 * tl],
    [79 - 0.75 * lf + back, 157.6 + low - 0.5 * tl],
  ];
  // Inside ends of the lips, where the skin meets the teeth.
  const apart = Math.min(1, (up + low) / 5);
  const inUp: Pt = [84 - 0.2 * uf, 148.4 - 2.8 * apart + 0.9 * uy];
  const inLow: Pt = [84.6 - 0.3 * lf + back, 148.4 + 3 * apart + 0.94 * low];

  // The corner of the open mouth, a soft curve between the two.
  const inside = Math.min(8, (up + low) * 0.3);
  const corner = `Q${n1((inUp[0] + inLow[0]) / 2 + inside)} ${n1((inUp[1] + inLow[1]) / 2)} ${pt(inLow)}`;

  // The face: still above the lips, swinging with the jaw below them.
  const chin: Pt[] = [J([76.2, 176.6]), J([73.2, 184.6]), J([72.8, 193.6]), J([77, 203.6]), J([87.4, 211.4]), J([105, 215.6]), J([130, 219.4])];
  chin[0][0] -= 0.3 * lf;
  const head =
    'M104 16L90 16C83 16 78.8 19 78.2 25C77.8 31 80.8 35 80.8 41C80.8 48.6 76 57 70 64.6C64.4 71.6 57.2 77.4 51.8 82.4C46.8 87.2 46.2 93.4 51.4 97.2C57 101.2 65 100.6 69.6 103.4C72.6 105.4 73.6 108.6 73.4 112' +
    through([[73.4, 112], [71.4 - 0.4 * uf, 119.4 + 0.5 * uy], upLip[0], [64.6 - 0.9 * uf, 134 + uy], [66 - 0.9 * uf, 142 + uy]]) +
    `L${pt(upLip[4])}L${pt(inUp)}${corner}L${pt(lowLip[1])}L${pt([lowLip[3][0] + 3, lowLip[3][1]])}` +
    through([[lowLip[3][0] + 3, lowLip[3][1]], lowLip[5], ...chin]) +
    `C${n1(chin[6][0] + 14)} ${n1(chin[6][1] + 2)} 160 232 162 262L300 262L300 16Z`;
  const neck = `M${pt(chin[5])}${through(chin.slice(5))}C${n1(chin[6][0] + 14)} ${n1(chin[6][1] + 2)} 160 232 162 262L300 262L300 186C276 206 214 216 ${pt(chin[6])}Z`;

  // The cave: everything dark behind the lips. The floor of the mouth is painted over it and rides the jaw.
  const cave =
    `M${pt(inUp)}${corner}L${pt(J([88.4, 154]))}L${pt(J([91, 170]))}L${pt(J([104, 190]))}L196 206L206 262L221 262` +
    `C224 220 226 160 224.4 122C222 112 212 106 200 104L118 104L92 118L87 ${n1(Math.min(140, inUp[1] - 2))}Z`;
  const s = spine(v);
  // The floor rises to the middle of the tongue, so the tongue sits on flesh; only a small hollow stays under the tip.
  const root: Pt[] = [7, 11, 15, 19, 23, 27].map((i) => s.c[i]);
  const sag = (p: Pt, k: number) => mixPt(p, J(p), k);
  const floorTop: Pt[] = [J([88.2, 169.6]), J([91.4, 165.6]), J([98.4, 165.6]), J([102.6, 170.6]), mixPt(J([109, 175]), side(s, 5, -1), 0.3), ...root, [203.4, 196], [208, 262]];
  const floor = `M${pt(floorTop[0])}${through([...floorTop])}L188 262${through([[188, 262], [181, 232], sag([166, 214], 0.45), sag([144, 207.4], 0.75), J([120, 204.6]), J([101, 199.4]), J([91, 188]), floorTop[0]])}Z`;

  // The hollow under the tip, in a soft shade rather than a black hole.
  const pocket = `M${pt(floorTop[1])}L${pt(s.c[2])}L${pt(s.c[9])}L${pt(J([118, 186]))}L${pt(J([96, 182]))}Z`;

  const vel = VEL_UP.map((p, i) => mixPt(p, VEL_DOWN[i], v[K.nose]));
  const roof = closed([...ROOF, ...vel, ...ROOF_TOP]);

  const shinePts: Pt[] = [];
  for (let i = 2; i <= 18; i += 2) shinePts.push(side(s, i, 0.56));
  ease(shinePts, 1, shinePts.length - 1, 4);

  return {
    head, neck, cave, roof, floor, pocket,
    tongue: closed(tongueOutline(v)),
    shine: open(shinePts),
    upLip: closed(upLip),
    lowLip: closed(lowLip),
    lipShine: open([mixPt(lowLip[2], lowLip[7], 0.24), mixPt(lowLip[3], lowLip[7], 0.2)]),
    jaw: `rotate(${(-rad * 180 / Math.PI).toFixed(2)} ${HINGE[0]} ${HINGE[1]})`,
    parts: { tip: side(s, 2, 0), middle: side(s, 12, 0), back: side(s, 21, 0) },
    mouthEnd: [Math.min(upLip[2][0], lowLip[3][0]) - 2, (upLip[4][1] + lowLip[2][1]) / 2],
    front: drawFront(v),
  };
}

function lips(v: number[]) {
  return {
    up: v[K.up], low: v[K.low], round: v[K.round], smile: v[K.smile], tuck: v[K.tuck], press: v[K.press],
  };
}

// ---------------------------------------------------------------- the front view (0,0 = where closed lips meet)

export interface FrontDrawing {
  outer: string; upper: string; hole: string; line: string; lowShine: string;
  teethUp: string; teethLow: string; tongue: string; tongueBack: string;
  chin: string;
  /** The little folds beside a smile. */
  cheeks: string;
}

function drawFront(v: number[]): FrontDrawing {
  const { up, low, round, smile, tuck, press } = lips(v);
  const jaw = v[K.jaw];
  const hw = 32 + 10 * smile - 13.5 * round + 1.5 * tuck - 0.06 * low * (1 - round);
  const cy = (low - up) * 0.3 - 6.4 * smile;
  const tU = 10 - 2 * smile - 3 * press + 1.4 * round - 1.6 * tuck;
  const tL = 12.4 - 2.4 * smile - 3.2 * press + 1 * round - 4 * tuck;
  const top = -up;
  const bot = mix(low, 2.2, tuck); // f: the lip meets the edge of the teeth
  const iw = hw - 3.4 - 6.8 * round;
  const sq = mix(mix(0.62, 0.7, smile), 1.02, round); // how square the corners of the opening are
  const topC = (top - 0.25 * cy) / 0.75;
  const botC = (bot - 0.25 * cy) / 0.75;
  const peak = top - tU;
  const px = mix(6.4, 5, round);

  const ru = mix(0.66, 0.98, round);
  const rl = mix(0.82, 1.02, round);

  const upperEdge = `C${n1(-hw * ru)} ${n1(mix(cy, peak, 0.55))} ${n1(-px * 2.3)} ${n1(peak)} ${n1(-px)} ${n1(peak)}C${n1(-px * 0.5)} ${n1(peak)} ${n1(-px * 0.4)} ${n1(peak + 2.4)} 0 ${n1(peak + 2.4)}C${n1(px * 0.4)} ${n1(peak + 2.4)} ${n1(px * 0.5)} ${n1(peak)} ${n1(px)} ${n1(peak)}C${n1(px * 2.3)} ${n1(peak)} ${n1(hw * ru)} ${n1(mix(cy, peak, 0.55))} ${n1(hw)} ${n1(cy)}`;
  const lowY = bot + tL;
  const lowerEdge = `C${n1(hw * rl)} ${n1(mix(cy, lowY, 0.62))} ${n1(hw * 0.5)} ${n1(lowY)} 0 ${n1(lowY)}C${n1(-hw * 0.5)} ${n1(lowY)} ${n1(-hw * rl)} ${n1(mix(cy, lowY, 0.62))} ${n1(-hw)} ${n1(cy)}`;
  const topEdge = `C${n1(iw * sq)} ${n1(topC)} ${n1(-iw * sq)} ${n1(topC)} ${n1(-iw)} ${n1(cy)}`;
  const botEdge = `C${n1(-iw * sq)} ${n1(botC)} ${n1(iw * sq)} ${n1(botC)} ${n1(iw)} ${n1(cy)}`;

  // Teeth. The top row never moves (it belongs to the skull); the bottom row rides the jaw.
  const edge = 2.6 - 7 * round;
  const lowEdge = jaw * 0.94 + 2.4 - 0.5 * round + 4 * round;
  const tw = Math.max(18, iw * 0.94);
  const teethUp = `M${n1(-tw)} -24L${n1(tw)} -24L${n1(tw)} ${n1(mix(edge, cy, 0.9) - 1)}Q${n1(tw * 0.56)} ${n1(edge + 0.5)} 0 ${n1(edge)}Q${n1(-tw * 0.56)} ${n1(edge + 0.5)} ${n1(-tw)} ${n1(mix(edge, cy, 0.9) - 1)}Z`;
  const lw = tw * 0.84;
  const teethLow = `M${n1(-lw)} ${n1(lowEdge + 1.6)}Q${n1(-lw * 0.5)} ${n1(lowEdge)} 0 ${n1(lowEdge)}Q${n1(lw * 0.5)} ${n1(lowEdge)} ${n1(lw)} ${n1(lowEdge + 1.6)}L${n1(lw)} ${n1(lowEdge + 30)}L${n1(-lw)} ${n1(lowEdge + 30)}Z`;

  // Tongue: a soft mound behind the bottom teeth; with the tip up, a rounder, narrower shape right behind the top teeth.
  const show = v[K.show];
  const tipUp = v[K.tipUp];
  const ty = mix(lowEdge - 0.34 * jaw, edge - 1, show);
  const tg = mix(20, 15, tipUp);
  const tongue = `M${n1(-tg - 3)} ${n1(ty + 34)}C${n1(-tg - 2)} ${n1(ty + 8)} ${n1(-tg * 0.84)} ${n1(ty)} 0 ${n1(ty)}C${n1(tg * 0.84)} ${n1(ty)} ${n1(tg + 2)} ${n1(ty + 8)} ${n1(tg + 3)} ${n1(ty + 34)}Z`;
  const by = ty - 5 - 0.16 * low + 14 * tipUp;
  const tongueBack = `M-20 ${n1(by + 30)}C-20 ${n1(by + 6)} -13 ${n1(by)} 0 ${n1(by)}C13 ${n1(by)} 20 ${n1(by + 6)} 20 ${n1(by + 30)}Z`;

  return {
    outer: `M${n1(-hw)} ${n1(cy)}${upperEdge}${lowerEdge}Z`,
    upper: `M${n1(-hw)} ${n1(cy)}${upperEdge}L${n1(iw)} ${n1(cy)}${topEdge}Z`,
    hole: `M${n1(iw)} ${n1(cy)}${topEdge}${botEdge}Z`,
    line: round > 0.5 ? 'M0 0' : `M${n1(-hw + 1.5)} ${n1(cy)}L${n1(-iw)} ${n1(cy)}M${n1(hw - 1.5)} ${n1(cy)}L${n1(iw)} ${n1(cy)}`,
    lowShine: `M${n1(-hw * 0.26)} ${n1(mix(bot, lowY, 0.5))}Q0 ${n1(mix(bot, lowY, 0.66))} ${n1(hw * 0.26)} ${n1(mix(bot, lowY, 0.5))}`,
    teethUp, teethLow, tongue, tongueBack,
    chin: `M-13 ${n1(lowY + 7.6)}Q0 ${n1(lowY + 11)} 13 ${n1(lowY + 7.6)}`,
    cheeks: `M${n1(-hw - 4)} ${n1(cy - 7)}Q${n1(-hw - 7.4)} ${n1(cy)} ${n1(-hw - 4)} ${n1(cy + 6)}M${n1(hw + 4)} ${n1(cy - 7)}Q${n1(hw + 7.4)} ${n1(cy)} ${n1(hw + 4)} ${n1(cy + 6)}`,
  };
}
