/**
 * maths.ts - the small maths behind the 3D figure: numbers, directions, turns and cameras.
 * No library: it is little code, and everything the figure needs is here in one place.
 */

/** A place or a direction: [right, up, towards you]. */
export type Vec3 = [number, number, number];
/** A turn in 3D (a "quaternion": the axis and the size of the turn in four numbers). */
export type Quat = [number, number, number, number];

// ---------- numbers ----------

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 0 to 1 with a soft start and a soft end. */
export function smooth(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/** Moves a value towards a goal. The result is the same on every screen, however many pictures a second it draws. */
export function ease(from: number, to: number, speed: number, dt: number): number {
  return to + (from - to) * Math.exp(-speed * dt);
}

/** An angle the short way round: between -180 and 180 degrees (in radians). */
export function wrapAngle(a: number): number {
  return a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
}

// ---------- directions ----------

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);

/** The same direction with length 1. */
export function norm(a: Vec3): Vec3 {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/** A place on a soft curve from a to b that leans towards `bend` (a "quadratic Bezier curve"), t from 0 to 1. */
export function curve(a: Vec3, bend: Vec3, b: Vec3, t: number): Vec3 {
  const x = (1 - t) * (1 - t);
  const y = 2 * t * (1 - t);
  const z = t * t;
  return [x * a[0] + y * bend[0] + z * b[0], x * a[1] + y * bend[1] + z * b[1], x * a[2] + y * bend[2] + z * b[2]];
}

/** The direction the curve runs in at t. */
export function curveDirection(a: Vec3, bend: Vec3, b: Vec3, t: number): Vec3 {
  return add(mul(sub(bend, a), 1 - t), mul(sub(b, bend), t));
}

// ---------- turns ----------

export const NO_TURN: Quat = [0, 0, 0, 1];

/** A turn around an axis (length 1). */
export function quatAxis(axis: Vec3, angle: number): Quat {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
}

/** A turn around the upright axis: what the plinth does. */
export const quatY = (angle: number): Quat => [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)];

/** First turn b, then turn a. */
export function quatMul(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

/** Turns a direction. */
export function quatTurn(q: Quat, v: Vec3): Vec3 {
  const axis: Vec3 = [q[0], q[1], q[2]];
  const t = mul(cross(axis, v), 2);
  return add(add(v, mul(t, q[3])), cross(axis, t));
}

/** The shortest turn that tips "straight up" onto this direction. */
export function quatFromUp(dir: Vec3): Quat {
  const d = norm(dir);
  if (d[1] < -0.9999) return [1, 0, 0, 0]; // straight down: any half turn will do
  const l = Math.hypot(d[2], d[0], 1 + d[1]);
  return [d[2] / l, 0, -d[0] / l, (1 + d[1]) / l];
}

/** A turn between two turns. */
export function quatMix(a: Quat, b: Quat, t: number): Quat {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; // the short way
  const q: Quat = [lerp(a[0], b[0] * s, t), lerp(a[1], b[1] * s, t), lerp(a[2], b[2] * s, t), lerp(a[3], b[3] * s, t)];
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

// ---------- cameras (4 x 4 tables of numbers, column by column, as the graphics chip wants them) ----------

export function mat4Mul(a: Float32Array, b: Float32Array): Float32Array {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}

/** A normal camera: things further away look smaller. */
export function mat4Perspective(fov: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}

/** A camera without perspective: what the lamp sees. */
export function mat4Ortho(w: number, h: number, near: number, far: number): Float32Array {
  return new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]);
}

/** Stands at `eye` and looks at `at`. */
export function mat4Look(eye: Vec3, at: Vec3): Float32Array {
  const z = norm(sub(eye, at));
  const x = norm(cross([0, 1, 0], z));
  const y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}
