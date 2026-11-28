/**
 * waist.ts - the waist-to-height ratio: waist divided by height, both in the same unit.
 *
 * Source: NICE guideline NG246 (Overweight and obesity management), for adults with a BMI under 35:
 *   0.4 to 0.49 healthy, 0.5 to 0.59 increased, 0.6 or more high.
 * In short: keep your waist under half your height. NICE lists no group under 0.4, so the app does not judge it.
 */
export const WAIST = {
  healthyFrom: 0.4,
  increasedFrom: 0.5,
  highFrom: 0.6,
  bmiBelow: 35, // the groups are only meant for a BMI under 35
  minCm: 40, // guards against typing mistakes
  maxCm: 200,
} as const;

export type WaistGroup = "unlisted" | "healthy" | "increased" | "high";

/** Waist divided by height. */
export function waistRatio(waistCm: number, heightCm: number): number {
  return waistCm / heightCm;
}

/** The NICE group for a ratio ("unlisted" = under 0.4). */
export function waistGroup(ratio: number): WaistGroup {
  if (ratio >= WAIST.highFrom) return "high";
  if (ratio >= WAIST.increasedFrom) return "increased";
  if (ratio >= WAIST.healthyFrom) return "healthy";
  return "unlisted";
}

/**
 * The ratio with two decimals, cut off instead of rounded up, so the number always fits its group
 * (0.497 is under half your height, and "0.50" would look like it is not).
 */
export function fmtRatio(ratio: number): string {
  return (Math.floor(ratio * 100 + 1e-9) / 100).toFixed(2);
}

/** The words for each group. */
export const WAIST_TEXT: Record<WaistGroup, { title: string; text: string }> = {
  unlisted: { title: "Under 0.40", text: "NICE lists no group for this, so the app does not judge it." },
  healthy: { title: "Healthy range", text: "Your waist is under half your height." },
  increased: {
    title: "Increased",
    text: "Your waist is half your height or more. NICE links this to a higher risk of health problems.",
  },
  high: {
    title: "High",
    text: "NICE links this range to a further increased risk. A good topic for your next doctor's visit.",
  },
};
