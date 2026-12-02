/**
 * quick.ts - the quick entry: "restaurant, about 700 kcal", when nothing better is known.
 * It is a guess and says so everywhere. What is not known stays "not known" and is never invented:
 * it counts as 0 in the sums, and Today tells how many entries have calories only.
 */
import type { LogEntry, Nutrients } from "./types";

/** The id quick entries carry instead of a food id. */
export const QUICK_ID = "quick";
export const QUICK_MAX_KCAL = 5000; // guards against typing mistakes

/** Is this log entry a quick one? */
export function isQuick(entry: Pick<LogEntry, "refId">): boolean {
  return entry.refId === QUICK_ID;
}

/** Nutrients of a quick entry: calories, and protein when the person knows it. */
export function quickNutrients(kcal: number, protein: number | null): Nutrients {
  return {
    kcal: Math.round(kcal),
    protein: protein ?? 0,
    carbs: 0,
    fat: 0,
    fiber: null,
    sugar: null,
    satFat: null,
    salt: null,
    iron: null,
    calcium: null,
    b12: null,
    vitD: null,
  };
}
