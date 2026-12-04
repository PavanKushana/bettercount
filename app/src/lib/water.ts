/**
 * water.ts - the drinks counter: how much to aim for, and the small sums behind the glass on Today.
 *
 * Source: the German Nutrition Society (DGE, "Gut essen und trinken", 2024) says about 1.5 litres of drinks
 * a day for adults. It is a guide, not a score: heat, sport and fever need more.
 * Drinks you log as food (juice, milk, coffee ...) count too, the DGE counts them as well. Alcohol does not:
 * it makes the body lose water.
 */
import type { Food, LogEntry } from "./types";

export const WATER = {
  guideMl: 1500, // DGE: about 1.5 litres a day
  glassMl: 250, // one glass of the six on Today
  maxMl: 8000, // a guard against tapping mistakes, not a recommendation
} as const;

/** What one tap can add. */
export const SIZES = [
  { ml: 200, name: "Cup" },
  { ml: 250, name: "Glass" },
  { ml: 500, name: "Bottle" },
] as const;
export type SizeMl = (typeof SIZES)[number]["ml"];

/** Food groups whose liquids count as water: drinks, coffee and tea, milk, and plant drinks. */
const WATER_GROUPS = ["drinks", "hotdrinks", "dairy", "plant"];
/** Liquids that do not count: alcohol (beer, wine ...) and cream, which is food. English and German words. */
const NOT_WATER = /\b(beer|wine|cider|radler|alcohol|liqueur|vodka|whisky|whiskey|rum|gin|cream)\b|bier|wein|sekt|likör|alkohol|sahne/i; // German words also inside others: Rotwein, Weißbier
const ALCOHOL_FREE = /alcohol[- ]free|alkoholfrei|non[- ]alcoholic/i;

/** Does a logged food also fill the water glasses? Liquids of the drink groups do; alcohol and cream do not. */
export function countsAsWater(food: Pick<Food, "name" | "category" | "base" | "gramsPerMl">): boolean {
  if (food.base !== "ml" && !food.gramsPerMl) return false; // not a liquid
  if (!WATER_GROUPS.includes(food.category)) return false;
  if (ALCOHOL_FREE.test(food.name)) return true;
  return !NOT_WATER.test(food.name);
}

/** How many ml of a day's logged food count as water. */
export function waterFromFood(entries: readonly LogEntry[], foodsById: ReadonlyMap<string, Food>): number {
  let ml = 0;
  for (const e of entries) {
    if (e.kind !== "food" || !e.ml) continue;
    const food = foodsById.get(e.refId);
    if (food && countsAsWater(food)) ml += e.ml;
  }
  return Math.round(ml);
}

// ---------- the size of one tap (a convenience of this phone, like light and dark) ----------

const SIZE_KEY = "gramometer-glass";

/** The size the last tap used, or a glass. */
export function getTapSize(): SizeMl {
  try {
    const saved = Number(localStorage.getItem(SIZE_KEY));
    return SIZES.find((s) => s.ml === saved)?.ml ?? WATER.glassMl;
  } catch {
    return WATER.glassMl;
  }
}

/** Remembers the size for the next visit. */
export function setTapSize(ml: SizeMl): void {
  try {
    localStorage.setItem(SIZE_KEY, String(ml));
  } catch {
    // storage blocked: the size still works until the screen closes
  }
}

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
