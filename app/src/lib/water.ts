/**
 * water.ts - the drinks counter: how much to aim for, and the small sums behind the glass on Today.
 *
 * Source: the German Nutrition Society (DGE, "Gut essen und trinken", 2024) says about 1.5 litres of drinks
 * a day for adults. It is a guide, not a score: heat, sport and fever need more.
 */
export const WATER = {
  guideMl: 1500, // DGE: about 1.5 litres a day
  glassMl: 250, // one tap
  maxMl: 8000, // a guard against tapping mistakes, not a recommendation
} as const;

/** A day's total after one tap (plus or minus a glass), kept between 0 and the guard. */
export function addWater(currentMl: number, changeMl: number): number {
  return Math.min(Math.max(currentMl + changeMl, 0), WATER.maxMl);
}

/** How full the drawn glass is: 0 = empty, 1 = the guide amount (it stays full after that). */
export function glassLevel(ml: number): number {
  return Math.min(Math.max(ml / WATER.guideMl, 0), 1);
}

/** "750 ml", "1.25 L". */
export function fmtWater(ml: number): string {
  if (ml < 1000) return `${Math.round(ml)} ml`;
  return `${(Math.round(ml / 10) / 100).toLocaleString("en-GB")} L`;
}
