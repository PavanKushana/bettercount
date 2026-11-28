/**
 * dialScale.ts - the numbers of the dial's scale, shared by the drawn dial (Dial.tsx) and the 3D one (Dial3D.tsx).
 */

// The scale covers 240 degrees, clockwise through the top, like a speedometer.
// Angles are in degrees as SVG draws them: 0 points right, 90 points down.
export const SCALE_START = 150; // lower left
export const SCALE_SWEEP = 240; // ends lower right (150 + 240 = 390, the same as 30)

/**
 * The top of the scale: 25% past the target (so "over" has room), or more on a big day,
 * rounded up to a whole step so the numbers on the scale stay round (0, 500, 1k ...).
 */
export function dialScale(kcalTarget: number, kcal: number): { max: number; step: number } {
  const wanted = Math.max(kcalTarget * 1.25, kcal * 1.08, 1000);
  const step = wanted > 5000 ? 1000 : 500;
  return { max: Math.ceil(wanted / step) * step, step };
}

/** Short numbers for the scale: 500, 1k, 1.5k, 2k. */
export function scaleLabel(v: number): string {
  return v < 1000 ? String(v) : `${v / 1000}k`;
}
