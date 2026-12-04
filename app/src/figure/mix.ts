/**
 * mix.ts - turns food into coloured slices: which part of its calories comes from which nutrient.
 *
 * The energy of each nutrient uses the EU label factors (Regulation (EU) 1169/2011, Annex XIV):
 * protein 4, carbohydrate 4, fat 9 and fibre 2 kcal per gram. The calories themselves are never recalculated:
 * the slices only show how the food's own calories are made up.
 */
import type { LogEntry, Meal, Nutrients } from "../lib/types";
import { SLICES } from "./skeleton";

/** "other" = calories the four nutrients do not explain: alcohol, or a quick entry without details. */
export const KINDS = ["protein", "fiber", "carbs", "fat", "other"] as const;
export type Kind = (typeof KINDS)[number];

const KCAL_PER_GRAM = { protein: 4, fiber: 2, carbs: 4, fat: 9 } as const;

/** Small differences between the label maths and the stated calories are normal, so "other" starts above this share. */
const EXPLAINED_ENOUGH = 0.85;

type Mix = Pick<Nutrients, "kcal" | "protein" | "carbs" | "fat" | "fiber">;

/** The calories from each nutrient, scaled so that they add up to the food's calories. */
export function energyMix(n: Mix): Record<Kind, number> {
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

/**
 * Splits `count` slices over parts, so that they always add up to exactly `count`.
 * Every part gets its whole number, and the slices left over go to the parts with the biggest remainder.
 */
export function splitSlices(parts: number[], count: number): number[] {
  const total = parts.reduce((s, p) => s + Math.max(p, 0), 0);
  if (total <= 0 || count <= 0) return parts.map(() => 0);
  const exact = parts.map((p) => (Math.max(p, 0) / total) * count);
  const slices = exact.map(Math.floor);
  let left = count - slices.reduce((s, n) => s + n, 0);
  const byRemainder = exact.map((e, i) => ({ i, rest: e - Math.floor(e) })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i, rest } of byRemainder) {
    if (left <= 0) break;
    if (rest === 0) continue; // never give a slice to a part that has nothing left to show
    slices[i] += 1;
    left -= 1;
  }
  return slices;
}

/** The number of slices per kind for `count` slices of a food, in the order of KINDS. */
export function sliceCounts(n: Mix, count: number): number[] {
  const mix = energyMix(n);
  return splitSlices(KINDS.map((k) => mix[k]), count);
}

/** One slice of the day. The key stays the same while the food stays the same, so a slice can fly to a new place. */
export interface DaySlice {
  key: string;
  kind: number; // index in KINDS
  food: string; // the id of the log entry
  meal: Meal;
  planned?: boolean; // food planned for the day, not eaten yet: drawn as an outline
}

const MEAL_ORDER: Meal[] = ["breakfast", "lunch", "snack", "dinner"];

/** Meal by meal, and inside a meal in the order it was logged. */
export function inOrder(entries: LogEntry[]): LogEntry[] {
  return [...entries].sort((a, b) => MEAL_ORDER.indexOf(a.meal) - MEAL_ORDER.indexOf(b.meal) || a.createdAt - b.createdAt);
}

/** How the slices are arranged: as eaten (breakfast at the feet), or sorted by nutrient. */
export type Arrangement = "eaten" | "nutrient";

/**
 * All slices of a day. One slice is 1 % of the calorie target. The rounding is done on the running total,
 * so the number of slices always fits the calories of the day and no food is lost in the rounding.
 * Planned food comes after everything eaten: its slices fill the next places, as outlines.
 */
export function daySlices(entries: LogEntry[], targetKcal: number, by: Arrangement = "eaten", planned: LogEntry[] = []): DaySlice[] {
  const perSlice = Math.max(targetKcal, 1) / SLICES;
  const eaten: DaySlice[] = [];
  const ahead: DaySlice[] = [];
  let kcalSoFar = 0;
  const add = (list: LogEntry[], into: DaySlice[], isPlanned: boolean) => {
    for (const e of inOrder(list)) {
      const before = Math.round(kcalSoFar / perSlice);
      kcalSoFar += Math.max(e.nutrients.kcal, 0);
      sliceCounts(e.nutrients, Math.round(kcalSoFar / perSlice) - before).forEach((amount, kind) => {
        for (let i = 0; i < amount; i++) into.push({ key: `${e.id}-${kind}-${i}`, kind, food: e.id, meal: e.meal, ...(isPlanned && { planned: true }) });
      });
    }
  };
  add(entries, eaten, false);
  add(planned, ahead, true);
  if (by === "nutrient") eaten.sort((a, b) => a.kind - b.kind); // a stable sort: foods stay together
  return [...eaten, ...ahead];
}

/** The same slices without the food they came from, for the small figures of the week. */
export function kindsOfDay(entries: LogEntry[], targetKcal: number): number[] {
  return daySlices(entries, targetKcal).map((s) => s.kind);
}
