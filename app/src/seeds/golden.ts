/**
 * golden.ts - where the seeds sit.
 *
 * A sunflower puts every new seed a fixed angle further round than the last one: the golden angle, about 137.5 degrees.
 * With that angle no seed ever lines up with an older one, so they fill a disc without gaps, however many there are.
 * The app uses the same rule for the day, for every food and for the nuts, so this file is the heart of the design.
 * Pure maths, no screen. See golden.test.ts.
 */

/** 137.5 degrees in radians: the full circle divided by the golden ratio, the short way round. */
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** How far out seed number i is (0 = the middle one). The square root gives every seed the same area. */
export function seedRadius(i: number, spacing: number): number {
  return spacing * Math.sqrt(i + 0.5);
}

/** The direction of seed number i. `twist` is added per seed: a tiny bit of it turns the disc into a whirl. */
export function seedAngle(i: number, twist = 0): number {
  return i * (GOLDEN_ANGLE + twist);
}

/** The spacing that makes `count` seeds fill a disc of this radius. */
export function spacingFor(count: number, radius: number): number {
  return radius / Math.sqrt(Math.max(count, 1) + 0.5);
}

/** The short way from one angle to another, between -180 and 180 degrees (in radians). */
export function shortTurn(from: number, to: number): number {
  const full = Math.PI * 2;
  const turn = (((to - from) % full) + full) % full;
  return turn > Math.PI ? turn - full : turn;
}

/**
 * Splits `count` seeds over parts, so that the seeds always add up to exactly `count`.
 * Every part gets its whole number, and the seeds left over go to the parts with the biggest remainder.
 */
export function splitSeeds(parts: number[], count: number): number[] {
  const total = parts.reduce((s, p) => s + Math.max(p, 0), 0);
  if (total <= 0 || count <= 0) return parts.map(() => 0);
  const exact = parts.map((p) => (Math.max(p, 0) / total) * count);
  const seeds = exact.map(Math.floor);
  let left = count - seeds.reduce((s, n) => s + n, 0);
  const byRemainder = exact.map((e, i) => ({ i, rest: e - Math.floor(e) })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i, rest } of byRemainder) {
    if (left <= 0) break;
    if (rest === 0) continue; // never give a seed to a part that has nothing left to show
    seeds[i] += 1;
    left -= 1;
  }
  return seeds;
}
