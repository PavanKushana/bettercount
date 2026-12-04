/**
 * skeleton.ts - the body made of 100 slices: where every slice sits, how big it is, and in which order a day fills them.
 * The figure is 1 tall and looks towards you. Pure numbers, see figure.test.ts.
 * It has three shapes: female (narrower shoulders, a clearer waist, wider hips), male (broader shoulders and chest,
 * a straighter waist, narrower hips) and the one in between for the welcome, before anybody has said who they are.
 * The shape only follows the sex you pick: it never gets thinner or fatter, whatever you eat or weigh.
 */
import { add, clamp, curve, curveDirection, lerp, smooth, type Vec3 } from "./maths";

/** Left and right as you see it on the screen: -1 = left, 1 = right. */
export type Side = -1 | 1;
export const SIDES: readonly Side[] = [-1, 1];

export type Limb = "leg" | "torso" | "neck" | "head" | "arm";

/** One place for a slice. */
export interface Slot {
  limb: Limb;
  side: Side | 0;
  y: number; // height above the floor; on an arm: how far along it, 0 = shoulder, 1 = fingertips
  rx: number; // half width
  rz: number; // half depth
  fwd: number; // how far it sits to the front
  way: number; // how far it is from the feet, along the body: the order in which a day fills the places
  first: boolean; // the first and the last one of a row have only one neighbour
  last: boolean;
}

export const SLICES = 100;
/** Half the height of a slice. */
export const HALF = 0.0067;
export const HIP = 0.468;
export const SHOULDER = 0.776;
export const SHOULDER_X = 0.122;
export const NECK = 0.826;
export const SPINE_FROM = 0.475;
export const SPINE = 0.351;
export const UPPER_ARM = 0.2;
export const FOREARM = 0.2; // with the hand

/** [at, half width, half depth, to the front] */
type Row = readonly [number, number, number, number];

const LEG: readonly Row[] = [
  [0.012, 0.029, 0.064, 0.03], [0.035, 0.027, 0.046, 0.018], [0.058, 0.023, 0.026, 0.001], [0.1, 0.0245, 0.029, -0.003],
  [0.15, 0.031, 0.038, -0.008], [0.2, 0.0345, 0.042, -0.009], [0.245, 0.0315, 0.036, -0.003], [0.275, 0.031, 0.036, 0.003],
  [0.31, 0.0345, 0.041, 0.003], [0.36, 0.041, 0.048, 0.001], [0.41, 0.047, 0.054, 0], [0.47, 0.051, 0.058, 0],
];
const TORSO: readonly Row[] = [
  [0.489, 0.086, 0.06, -0.002], [0.515, 0.096, 0.066, -0.004], [0.545, 0.096, 0.066, -0.004], [0.58, 0.086, 0.06, 0],
  [0.615, 0.078, 0.054, 0.003], [0.645, 0.08, 0.056, 0.005], [0.68, 0.088, 0.061, 0.007], [0.715, 0.097, 0.065, 0.007],
  [0.745, 0.103, 0.065, 0.005], [0.772, 0.103, 0.059, 0.001], [0.79, 0.088, 0.05, -0.003], [0.812, 0.052, 0.04, -0.005],
];
/** The female body: a clearer waist, wider hips, a little more depth at the chest, narrower at the top. */
const TORSO_FEMALE: readonly Row[] = [
  [0.489, 0.094, 0.064, -0.004], [0.515, 0.106, 0.07, -0.006], [0.545, 0.104, 0.068, -0.005], [0.58, 0.088, 0.06, -0.001],
  [0.615, 0.072, 0.051, 0.002], [0.645, 0.074, 0.053, 0.004], [0.68, 0.083, 0.062, 0.009], [0.715, 0.091, 0.07, 0.012],
  [0.745, 0.094, 0.064, 0.006], [0.772, 0.093, 0.056, 0.001], [0.79, 0.08, 0.048, -0.003], [0.812, 0.048, 0.038, -0.005],
];
/** The male body: a broader chest, a straighter waist, narrower hips. */
const TORSO_MALE: readonly Row[] = [
  [0.489, 0.084, 0.06, -0.002], [0.515, 0.09, 0.064, -0.003], [0.545, 0.09, 0.064, -0.003], [0.58, 0.086, 0.061, 0],
  [0.615, 0.084, 0.058, 0.003], [0.645, 0.088, 0.06, 0.005], [0.68, 0.097, 0.064, 0.007], [0.715, 0.106, 0.068, 0.008],
  [0.745, 0.112, 0.068, 0.006], [0.772, 0.112, 0.062, 0.001], [0.79, 0.096, 0.052, -0.003], [0.812, 0.056, 0.042, -0.005],
];
/** Female thighs: a little wider at the top, where the hips are. */
const LEG_FEMALE: readonly Row[] = LEG.map(([at, rx, rz, fwd]) => [at, rx + 0.006 * Math.max(0, (at - 0.3) / 0.17), rz + 0.003 * Math.max(0, (at - 0.3) / 0.17), fwd] as const);
/** The arm ends in a mitten: a narrow wrist, a flat wide hand and a round end (the thumb is drawn on its own). */
const ARM: readonly Row[] = [
  [0, 0.026, 0.032, 0], [0.05, 0.034, 0.038, 0], [0.12, 0.036, 0.039, 0], [0.22, 0.031, 0.034, 0], [0.35, 0.0265, 0.03, 0],
  [0.46, 0.0235, 0.026, 0], [0.55, 0.0255, 0.0295, 0], [0.64, 0.0235, 0.0265, 0], [0.74, 0.0185, 0.021, 0],
  [0.8, 0.0145, 0.0185, 0], [0.86, 0.0165, 0.031, 0], [0.93, 0.0168, 0.033, 0], [1, 0.0145, 0.026, 0],
];
const HEAD = [0.62, 0.84, 0.96, 1, 0.96, 0.82, 0.5]; // from the chin to the top

/** Reads a table at any point between its rows. */
function readRow(table: readonly Row[], at: number): Row {
  if (at <= table[0][0]) return table[0];
  for (let i = 1; i < table.length; i++) {
    const [a, b] = [table[i - 1], table[i]];
    if (at > b[0]) continue;
    const t = (at - a[0]) / (b[0] - a[0]);
    const k = (smooth(t) + t) / 2;
    return [at, lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)];
  }
  return table[table.length - 1];
}

/** One of the three shapes: its tables, how wide the arms are, and where shoulders and hips sit. */
interface Build {
  leg: readonly Row[];
  torso: readonly Row[];
  arm: number; // the arms' width, times
  shoulderX: number;
  hipX: number;
}
const BUILDS = {
  female: { leg: LEG_FEMALE, torso: TORSO_FEMALE, arm: 0.92, shoulderX: 0.113, hipX: 0.061 },
  neutral: { leg: LEG, torso: TORSO, arm: 1, shoulderX: SHOULDER_X, hipX: 0.057 },
  male: { leg: LEG, torso: TORSO_MALE, arm: 1.06, shoulderX: 0.131, hipX: 0.056 },
} as const satisfies Record<string, Build>;

/** Builds the 100 places: 2 x 21 for the legs, 14 for the body, 1 for the neck, 7 for the head and 2 x 18 for the arms. */
function buildSlots(build: Build = BUILDS.neutral): Slot[] {
  const slots: Slot[] = [];
  const row = (count: number, make: (i: number) => Omit<Slot, "first" | "last">) => {
    for (let i = 0; i < count; i++) slots.push({ ...make(i), first: i === 0, last: i === count - 1 });
  };
  for (const side of SIDES) {
    row(21, (i) => {
      const y = 0.012 + i * 0.0226;
      const [, rx, rz, fwd] = readRow(build.leg, y);
      return { limb: "leg", side, y, rx, rz, fwd, way: y + (side > 0 ? 0.001 : 0) };
    });
  }
  row(14, (i) => {
    const y = 0.4895 + i * 0.0248;
    const [, rx, rz, fwd] = readRow(build.torso, y);
    return { limb: "torso", side: 0, y, rx, rz, fwd, way: y };
  });
  row(1, () => ({ limb: "neck", side: 0, y: 0.837, rx: 0.029, rz: 0.032, fwd: -0.002, way: 0.837 }));
  row(HEAD.length, (i) => {
    const y = 0.8615 + i * 0.0222;
    return { limb: "head", side: 0, y, rx: 0.0585 * HEAD[i], rz: 0.067 * HEAD[i], fwd: 0.006, way: y };
  });
  for (const side of SIDES) {
    row(18, (i) => {
      const y = i / 17;
      const [, rx0, rz0, fwd] = readRow(ARM, y);
      const [rx, rz] = [rx0 * build.arm, rz0 * build.arm];
      // the hands fill up last, together with the top of the head
      return { limb: "arm", side, y, rx, rz, fwd, way: 0.8 + y * 0.205 + (side > 0 ? 0.001 : 0) };
    });
  }
  return slots;
}

export const SLOTS: readonly Slot[] = buildSlots();

// ---------- the shape of a figure: female, male, or anything in between while it changes ----------

/** The sizes of all 100 places for one shape, and where shoulders and hips are. */
export interface BodyShape {
  rx: number[];
  rz: number[];
  fwd: number[];
  shoulderX: number;
  hipX: number;
}

function shapeOf(build: Build): BodyShape {
  const slots = buildSlots(build);
  return { rx: slots.map((s) => s.rx), rz: slots.map((s) => s.rz), fwd: slots.map((s) => s.fwd), shoulderX: build.shoulderX, hipX: build.hipX };
}
const SHAPES = { female: shapeOf(BUILDS.female), neutral: shapeOf(BUILDS.neutral), male: shapeOf(BUILDS.male) };

/** -1 = female, 0 = the shape before anybody has said, 1 = male. */
export function buildOf(sex: "female" | "male" | null | undefined): number {
  return sex === "female" ? -1 : sex === "male" ? 1 : 0;
}

/** The shape at a build between -1 and 1 (in between while it changes from one to the other). */
export function bodyShape(build: number): BodyShape {
  const b = clamp(build, -1, 1);
  const other = b < 0 ? SHAPES.female : SHAPES.male;
  const k = Math.abs(b);
  const mix = (a: number[], c: number[]) => a.map((v, i) => lerp(v, c[i], k));
  const n = SHAPES.neutral;
  return { rx: mix(n.rx, other.rx), rz: mix(n.rz, other.rz), fwd: mix(n.fwd, other.fwd), shoulderX: lerp(n.shoulderX, other.shoulderX, k), hipX: lerp(n.hipX, other.hipX, k) };
}

/** FILL[0] is the place that fills first (a foot), FILL[99] the one that fills last. */
export const FILL: readonly number[] = SLOTS.map((_s, i) => i).sort((a, b) => SLOTS[a].way - SLOTS[b].way);
/** The other way round: when does place i fill? */
export const FILL_OF: readonly number[] = SLOTS.map((_s, i) => FILL.indexOf(i));

export const HEAD_TOP = SLOTS.findIndex((s) => s.limb === "head" && s.last);
/** The slice of the head that carries the eyes. */
export const EYE_SLOT = HEAD_TOP - 3;
export const WAIST_SLOT = SLOTS.findIndex((s) => s.limb === "torso" && s.y > 0.6);

/** Where an arm is: 0 = hanging, 1 = up in its hoop. Returns [angle from straight down, bend of the elbow]. */
export function armPose(part: number): [number, number] {
  const t = clamp(part, 0, 1.05);
  return [lerp(0.2, 2.42, t), lerp(-0.05, 0.34, t) + 4 * t * (1 - t) * 0.5];
}

/** Where the hand is when the arm is at `part`, before the body turns. The hoops hang at handPlace(side, 1). */
export function handPlace(side: Side, part: number): Vec3 {
  const [a, b] = armPose(part);
  const hand = FOREARM * 0.86; // the middle of the hand, not the fingertips
  return [side * (SHOULDER_X + Math.sin(a) * UPPER_ARM + Math.sin(a + b) * hand), SHOULDER - Math.cos(a) * UPPER_ARM - Math.cos(a + b) * hand, 0];
}

/** Shoulder, the point the arm leans to, and fingertips of an arm in the plane of the body. */
export function armCurve(side: Side, part: number, shoulderX = SHOULDER_X): [Vec3, Vec3, Vec3] {
  const [a, b] = armPose(part);
  const shoulder: Vec3 = [side * shoulderX, SHOULDER, 0];
  const elbow = add(shoulder, [side * Math.sin(a) * UPPER_ARM, -Math.cos(a) * UPPER_ARM, 0]);
  const tips = add(elbow, [side * Math.sin(a + b) * FOREARM, -Math.cos(a + b) * FOREARM, 0]);
  return [shoulder, bendThrough(shoulder, elbow, tips), tips];
}

/** The point a curve from a to b has to lean to so that it passes through `middle`. */
export function bendThrough(a: Vec3, middle: Vec3, b: Vec3): Vec3 {
  return [2 * middle[0] - (a[0] + b[0]) / 2, 2 * middle[1] - (a[1] + b[1]) / 2, 2 * middle[2] - (a[2] + b[2]) / 2];
}

/** A slice seen from the front, flat: for the drawn figure (icons, cards, and browsers without 3D). */
export interface FlatSlice {
  slot: number;
  x: number;
  y: number;
  w: number;
  angle: number; // in degrees, clockwise
}

/** The whole figure from the front, with both arms somewhere between hanging (0) and up (1), in a shape (-1 to 1). */
export function flatFigure(left: number, right: number, build = 0): FlatSlice[] {
  const shape = bodyShape(build);
  return SLOTS.map((s, slot) => {
    const w = shape.rx[slot] * 2;
    if (s.limb === "arm") {
      const [a, bend, b] = armCurve(s.side as Side, s.side < 0 ? left : right, shape.shoulderX);
      const p = curve(a, bend, b, s.y);
      const d = curveDirection(a, bend, b, s.y);
      return { slot, x: p[0], y: p[1], w, angle: (Math.atan2(d[0], -d[1]) * -180) / Math.PI };
    }
    const x = s.limb === "leg" ? s.side * lerp(0.067, shape.hipX, s.y / HIP) : 0;
    return { slot, x, y: s.y, w, angle: 0 };
  });
}

/** The slice of each hand that carries the thumb: [left, right]. */
export const THUMB_SLOTS = SIDES.map((side) => SLOTS.findIndex((s) => s.limb === "arm" && s.side === side && Math.abs(s.y - 15 / 17) < 1e-6));
