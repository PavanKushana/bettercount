/**
 * nutrition.ts - small maths helpers for nutrients: scale "per 100 g" to a real amount, add things up,
 * and work out one serving of a home-cooked dish from its ingredients.
 *
 * Optional values (sugar, saturated fat, salt, and the vitamins and minerals iron, calcium, B12 and
 * vitamin D) can be null when a source has no number.
 * When adding up, a missing value counts as 0. That can under-count a little, so the app writes
 * "about" next to those totals.
 * Fibre can be missing too (EU labels do not have to show it). A sum remembers that in fiberPartial,
 * and the app then says "at least", because fibre is a goal and a hidden 0 would be wrong.
 */
import type { Food, Nutrients, NutrientTotals, Recipe } from "./types";

/** All-zero nutrients: the starting point when adding things up. */
export function emptyNutrients(): NutrientTotals {
  return { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, satFat: 0, salt: 0, iron: 0, calcium: 0, b12: 0, vitD: 0 };
}

/** Multiplies an optional value, keeping "not known" (null or undefined) as null. */
function scaleOptional(value: number | null | undefined, factor: number): number | null {
  return value === null || value === undefined ? null : value * factor;
}

/** Nutrients for `grams` of a food whose values are given per 100 g. */
export function nutrientsForGrams(per100g: Nutrients, grams: number): Nutrients {
  const f = grams / 100;
  return {
    kcal: per100g.kcal * f,
    protein: per100g.protein * f,
    carbs: per100g.carbs * f,
    fat: per100g.fat * f,
    fiber: scaleOptional(per100g.fiber, f),
    ...(per100g.fiberPartial ? { fiberPartial: true } : {}),
    sugar: scaleOptional(per100g.sugar, f),
    satFat: scaleOptional(per100g.satFat, f),
    salt: scaleOptional(per100g.salt, f),
    iron: scaleOptional(per100g.iron, f),
    calcium: scaleOptional(per100g.calcium, f),
    b12: scaleOptional(per100g.b12, f),
    vitD: scaleOptional(per100g.vitD, f),
  };
}

/** Multiplies every nutrient by a factor (for example 1.5 servings). */
export function scaleNutrients(n: Nutrients, factor: number): Nutrients {
  // Same maths as "grams of a per-100 g food": a factor of 1.5 is like 150 g of a 100 g base.
  return nutrientsForGrams(n, factor * 100);
}

/** Adds two sets of nutrients. A missing optional value counts as 0. */
export function addNutrients(a: Nutrients, b: Nutrients): NutrientTotals {
  const fiberPartial = a.fiber === null || b.fiber === null || a.fiberPartial || b.fiberPartial;
  return {
    kcal: a.kcal + b.kcal,
    protein: a.protein + b.protein,
    carbs: a.carbs + b.carbs,
    fat: a.fat + b.fat,
    fiber: (a.fiber ?? 0) + (b.fiber ?? 0),
    ...(fiberPartial ? { fiberPartial: true } : {}),
    sugar: (a.sugar ?? 0) + (b.sugar ?? 0),
    satFat: (a.satFat ?? 0) + (b.satFat ?? 0),
    salt: (a.salt ?? 0) + (b.salt ?? 0),
    iron: (a.iron ?? 0) + (b.iron ?? 0),
    calcium: (a.calcium ?? 0) + (b.calcium ?? 0),
    b12: (a.b12 ?? 0) + (b.b12 ?? 0),
    vitD: (a.vitD ?? 0) + (b.vitD ?? 0),
  };
}

/** Adds up a list of nutrients (for a meal, a day or a week). */
export function sumNutrients(list: Nutrients[]): NutrientTotals {
  return list.reduce<NutrientTotals>(addNutrients, emptyNutrients());
}

/**
 * Rounds the values for storing or showing: kcal to whole numbers, grams to 1 decimal, salt to 2.
 * Vitamins and minerals: calcium (mg) to whole numbers, iron (mg), B12 and vitamin D (µg) to 2 decimals,
 * because they are small numbers (an egg has about 0.5 µg of B12).
 * We round only at the end, so small rounding errors do not pile up when adding many items.
 */
export function roundNutrients(n: Nutrients): Nutrients {
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const r2 = (x: number | null | undefined) => (x === null || x === undefined ? null : Math.round(x * 100) / 100);
  return {
    kcal: Math.round(n.kcal),
    protein: r1(n.protein),
    carbs: r1(n.carbs),
    fat: r1(n.fat),
    fiber: n.fiber === null ? null : r1(n.fiber),
    ...(n.fiberPartial ? { fiberPartial: true } : {}),
    sugar: n.sugar === null ? null : r1(n.sugar),
    satFat: n.satFat === null ? null : r1(n.satFat),
    salt: n.salt === null ? null : Math.round(n.salt * 100) / 100,
    iron: r2(n.iron),
    calcium: n.calcium === null || n.calcium === undefined ? null : Math.round(n.calcium),
    b12: r2(n.b12),
    vitD: r2(n.vitD),
  };
}

/** Result of working out a dish: per serving, plus any ingredient ids we could not find. */
export interface RecipeNutrition {
  perServing: Nutrients;
  totalGrams: number;
  missingFoodIds: string[];
}

/**
 * Nutrition of ONE serving of a dish: add up every ingredient, then divide by the number of servings.
 * Cooking adds or removes water, but the nutrients in the pot stay the same, so the raw weights work.
 */
export function recipeNutrition(recipe: Recipe, foodsById: Map<string, Food>): RecipeNutrition {
  const parts: Nutrients[] = [];
  const missing: string[] = [];
  let totalGrams = 0;
  for (const ing of recipe.ingredients) {
    const food = foodsById.get(ing.foodId);
    if (!food) {
      missing.push(ing.foodId);
      continue;
    }
    parts.push(nutrientsForGrams(food.per100g, ing.grams));
    totalGrams += ing.grams;
  }
  const servings = recipe.servings > 0 ? recipe.servings : 1;
  return { perServing: scaleNutrients(sumNutrients(parts), 1 / servings), totalGrams, missingFoodIds: missing };
}

/** Share of a target reached, 0.62 = 62%. Returns 0 when there is no target. */
export function progress(value: number, target: number): number {
  return target > 0 ? value / target : 0;
}
