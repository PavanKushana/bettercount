/**
 * foodForm.ts - the checks and conversions behind the food form (no screen code, so it is easy to test).
 *
 * Required are the seven values every EU label has: energy, fat, saturates, carbohydrate, sugars, protein, salt.
 * Fibre, vitamins and minerals are optional, because labels do not have to show them. Empty means "not known".
 */
import { text } from "./text";
import type { Nutrients } from "./types";

export type NumKey = Exclude<keyof Nutrients, "fiberPartial">;
export type FormValues = Record<NumKey, number | null>;

/** In the order of an EU label. */
export const REQUIRED_KEYS: NumKey[] = ["kcal", "fat", "satFat", "carbs", "sugar", "protein", "salt"];
export const MICRO_FIELD_KEYS: NumKey[] = ["iron", "calcium", "b12", "vitD"];
export const ALL_KEYS: NumKey[] = [...REQUIRED_KEYS, "fiber", ...MICRO_FIELD_KEYS];

/** The unit of each box. */
export const FIELD_UNIT: Record<NumKey, string> = {
  kcal: "kcal", fat: "g", satFat: "g", carbs: "g", sugar: "g", fiber: "g", protein: "g", salt: "g",
  iron: "mg", calcium: "mg", b12: "µg", vitD: "µg",
};

const r2 = (x: number) => Math.round(x * 100) / 100;

/** Saved values -> form boxes (empty = not known). `factor` turns per 100 g into per 100 ml for a liquid. */
export function toFormValues(n: Nutrients | undefined, factor = 1): FormValues {
  const out = {} as FormValues;
  for (const key of ALL_KEYS) {
    const value = n?.[key] ?? null;
    out[key] = value === null || factor === 1 ? value : r2(value * factor);
  }
  return out;
}

/**
 * Form boxes -> values to save. A box you did not touch gets its exact original back: turning 3.2 g into "per 100 ml"
 * and back again would give 3.201, and the app would think you changed it.
 */
export function fromFormValues(values: FormValues, original: Nutrients | undefined, factor = 1): Nutrients {
  const shown = toFormValues(original, factor);
  const out = {} as FormValues;
  for (const key of ALL_KEYS) {
    const value = values[key];
    if (original && value === shown[key]) out[key] = original[key] ?? null;
    else out[key] = value === null || factor === 1 ? value : r2(value / factor);
  }
  // the four main numbers can not be empty (checkFoodValues makes sure of it before saving)
  return { ...out, kcal: out.kcal ?? 0, protein: out.protein ?? 0, carbs: out.carbs ?? 0, fat: out.fat ?? 0 };
}

interface CheckOptions {
  unit?: "g" | "ml"; // what the numbers are per 100 of
  /**
   * Editing: the values the form opened with. What you did not touch is not judged: a source may lack a value
   * (sugar of a dal), and lab values can disagree a little (USDA milk: 5.0 g sugar in 4.8 g carbohydrate).
   */
  before?: Partial<FormValues>;
}

/**
 * Checks the typed values. Returns hard errors (block saving) and a soft warning when the calories do not match
 * the label maths (protein x 4 + carbs x 4 + fat x 9 + fibre x 2). It only warns: labels round their numbers.
 * A missing key (undefined) is treated like an empty box (null).
 */
export function checkFoodValues(
  name: string,
  v: Partial<FormValues>,
  { unit = "g", before }: CheckOptions = {},
): { errors: string[]; warning: string | null } {
  const errors: string[] = [];
  const T = text.errors;
  const untouched = (...keys: NumKey[]) => before !== undefined && keys.every((k) => (v[k] ?? null) === (before[k] ?? null));
  if (!name.trim()) errors.push(T.noName);
  for (const key of ALL_KEYS) {
    const x = v[key];
    if (x === null || x === undefined) {
      if (REQUIRED_KEYS.includes(key) && !untouched(key)) errors.push(T.missing(text.nutrients[key]));
    } else if (x < 0) errors.push(T.negative(text.nutrients[key]));
  }
  const grams = (v.protein ?? 0) + (v.carbs ?? 0) + (v.fat ?? 0) + (v.fiber ?? 0) + (v.salt ?? 0);
  // 100 g hold at most 100 g; 100 ml of something thick (syrup) weigh up to about 140 g
  if (!untouched("protein", "carbs", "fat", "fiber", "salt") && grams > (unit === "ml" ? 140 : 100.5)) errors.push(T.tooHeavy(unit));
  if ((v.kcal ?? 0) > 900) errors.push(T.tooManyKcal(unit));
  if (!untouched("sugar", "carbs") && v.sugar != null && v.carbs != null && v.sugar > v.carbs + 0.05) errors.push(T.sugarOverCarbs);
  if (!untouched("satFat", "fat") && v.satFat != null && v.fat != null && v.satFat > v.fat + 0.05) errors.push(T.satOverFat);

  let warning: string | null = null;
  if (errors.length === 0 && v.kcal != null) {
    const fromParts = (v.protein ?? 0) * 4 + (v.carbs ?? 0) * 4 + (v.fat ?? 0) * 9 + (v.fiber ?? 0) * 2;
    if (Math.abs(fromParts - v.kcal) > Math.max(25, v.kcal * 0.15)) warning = T.maths(Math.round(fromParts), Math.round(v.kcal));
  }
  return { errors, warning };
}
