/**
 * mix.ts - turns food into coloured seeds: which part of its calories comes from which nutrient.
 *
 * The energy of each nutrient uses the EU label factors (Regulation (EU) 1169/2011, Annex XIV):
 * protein 4, carbohydrate 4, fat 9 and fibre 2 kcal per gram. The calories themselves are never recalculated:
 * the seeds only show how the food's own calories are made up.
 */
import type { LogEntry, Nutrients } from "../lib/types";
import { splitSeeds } from "./golden";

/** One seed on the day stands for this many calories. */
export const KCAL_PER_SEED = 10;

/** "other" = calories the four nutrients do not explain: alcohol, or a quick entry without details. */
export const SEED_KINDS = ["protein", "fiber", "carbs", "fat", "other"] as const;
export type SeedKind = (typeof SEED_KINDS)[number];

const KCAL_PER_GRAM = { protein: 4, fiber: 2, carbs: 4, fat: 9 } as const;

/** Small differences between the label maths and the stated calories are normal, so "other" starts above this share. */
const EXPLAINED_ENOUGH = 0.85;

/** The calories from each nutrient, scaled so that they add up to the food's calories. */
export function energyMix(n: Pick<Nutrients, "kcal" | "protein" | "carbs" | "fat" | "fiber">): Record<SeedKind, number> {
  const raw = {
    protein: Math.max(n.protein, 0) * KCAL_PER_GRAM.protein,
    fiber: Math.max(n.fiber ?? 0, 0) * KCAL_PER_GRAM.fiber,
    carbs: Math.max(n.carbs, 0) * KCAL_PER_GRAM.carbs,
    fat: Math.max(n.fat, 0) * KCAL_PER_GRAM.fat,
  };
  const explained = raw.protein + raw.fiber + raw.carbs + raw.fat;
  const kcal = Math.max(n.kcal, 0);
  if (kcal === 0) return { protein: 0, fiber: 0, carbs: 0, fat: 0, other: 0 };
  const other = explained < kcal * EXPLAINED_ENOUGH ? kcal - explained : 0;
  const scale = explained > 0 ? (kcal - other) / explained : 0;
  return { protein: raw.protein * scale, fiber: raw.fiber * scale, carbs: raw.carbs * scale, fat: raw.fat * scale, other };
}

/** The number of seeds per kind for `count` seeds of a food, in the order of SEED_KINDS. */
export function seedCounts(n: Pick<Nutrients, "kcal" | "protein" | "carbs" | "fat" | "fiber">, count: number): number[] {
  const mix = energyMix(n);
  return splitSeeds(SEED_KINDS.map((k) => mix[k]), count);
}

/** One seed of the day. The key stays the same while the food stays the same, so a seed can travel to a new place. */
export interface DaySeed {
  key: string;
  kind: SeedKind;
  entryId: string;
  meal: LogEntry["meal"];
}

/**
 * All seeds of a day, food by food (first logged first). One seed is 10 kcal. The rounding is done on the running total,
 * so the number of seeds always fits the calories of the day and no food is lost in the rounding.
 */
export function daySeeds(entries: LogEntry[]): DaySeed[] {
  const seeds: DaySeed[] = [];
  let kcalSoFar = 0;
  for (const e of [...entries].sort((a, b) => a.createdAt - b.createdAt)) {
    const before = Math.round(kcalSoFar / KCAL_PER_SEED);
    kcalSoFar += Math.max(e.nutrients.kcal, 0);
    const count = Math.round(kcalSoFar / KCAL_PER_SEED) - before;
    seedCounts(e.nutrients, count).forEach((amount, k) => {
      for (let i = 0; i < amount; i++) seeds.push({ key: `${e.id}-${k}-${i}`, kind: SEED_KINDS[k], entryId: e.id, meal: e.meal });
    });
  }
  return seeds;
}

/** How the seeds are arranged: rings by nutrient, or rings by meal (breakfast in the middle). */
export type Arrangement = "nutrient" | "meal";

const MEAL_ORDER: LogEntry["meal"][] = ["breakfast", "lunch", "snack", "dinner"];

/** A seed with its place in the spiral (0 = the middle). Meals are kept apart by a few empty places. */
export interface PlacedSeed extends DaySeed {
  place: number;
}

/** The empty places between two meals. Further out a ring holds more seeds, so the same gap needs more places. */
export function mealGap(place: number): number {
  return Math.max(4, Math.round(1.9 * Math.sqrt(place)));
}

/** Gives every seed its place. */
export function arrange(seeds: DaySeed[], by: Arrangement): PlacedSeed[] {
  const kindRank = (s: DaySeed) => SEED_KINDS.indexOf(s.kind);
  if (by === "nutrient") {
    const sorted = [...seeds].sort((a, b) => kindRank(a) - kindRank(b)); // a stable sort: foods stay together inside a ring
    return sorted.map((s, place) => ({ ...s, place }));
  }
  const out: PlacedSeed[] = [];
  let place = 0;
  for (const meal of MEAL_ORDER) {
    const inMeal = seeds.filter((s) => s.meal === meal).sort((a, b) => kindRank(a) - kindRank(b));
    if (inMeal.length === 0) continue;
    if (out.length > 0) place += mealGap(place);
    for (const s of inMeal) out.push({ ...s, place: place++ });
  }
  return out;
}
