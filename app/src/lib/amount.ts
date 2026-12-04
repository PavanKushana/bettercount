/**
 * amount.ts - "how much did you eat?" maths, shared by the Add and Edit screens.
 *
 * A food can be measured in grams, in one of its portions ("1 bowl (150 g)"), and a liquid in ml.
 * "Base" is the unit a food's numbers are for: grams, or ml for a drink typed in from a "per 100 ml" label.
 * A dish is measured in servings ("2 rotis", "1.5 bowls").
 */
import type { RecipeWithNutrition } from "./catalog";
import { fmtG, fmtQty, servingsLabel } from "./format";
import { nutrientsForGrams, roundNutrients, scaleNutrients } from "./nutrition";
import { text } from "./text";
import type { Food, LogEntry, Meal, Nutrients } from "./types";

/** Something you can log: a food or a dish. */
export type Pickable = { kind: "food"; food: Food } | { kind: "recipe"; recipe: RecipeWithNutrition };

/** An amount: a unit ("g", "ml", a portion label or a serving label) and how many of it. */
export interface Amount {
  unit: string;
  quantity: number;
}

export const GRAMS = "g";
export const ML = "ml";
export type BaseUnit = typeof GRAMS | typeof ML;

/** Serving labels you count one by one (2 rotis, 3 idlis). Everything else (bowl, plate, cup) goes in halves. */
const COUNTABLE = ["roti", "chapati", "dosa", "idli", "pesarattu", "omelette", "egg", "piece", "slice", "biscuit", "laddu", "vada", "puri", "paratha"];

/** How much the + and - buttons change a dish amount: 1 for countable things, 0.5 for bowls and plates. */
export function servingStep(servingLabel: string): number {
  return COUNTABLE.includes(servingLabel.trim().toLowerCase()) ? 1 : 0.5;
}

/** Words in a portion label that mean a whole piece (English and German): eggs and slices go up by 1, cups by 0.5. */
const PIECE_WORDS = /\b(egg|slice|piece|cookie|biscuit|croissant|date|clove|roll|small|medium|large|roti|chapati|naan|bagel|wrap|pita|pretzel|stick|nut|drumstick|thigh|wing|fillet|steak|sausage|patty|ei|eier|scheiben?|stück|brötchen|zehe)\b/i;

/** How much the + and - buttons change a portion of a food. */
export function portionStep(label: string): number {
  return PIECE_WORDS.test(label) ? 1 : 0.5;
}

/** The unit a food's numbers are for. */
export function baseUnit(food: Food): BaseUnit {
  return food.base ?? GRAMS;
}

/** The plain units a food can be measured in, the usual one first. */
export function plainUnits(food: Food): BaseUnit[] {
  if (food.base === ML) return [ML]; // the weight is not known, so no grams
  return food.gramsPerMl ? [ML, GRAMS] : [GRAMS];
}

/** Nutrients per 100 of a unit. Liquids are shown per 100 ml, like on EU labels. */
export function nutrientsPer100(food: Food, unit: BaseUnit = plainUnits(food)[0]): Nutrients {
  return unit === ML && food.base !== ML ? scaleNutrients(food.per100g, food.gramsPerMl ?? 1) : food.per100g;
}

/** The id of a pickable item. */
export function pickableId(item: Pickable): string {
  return item.kind === "food" ? item.food.id : item.recipe.id;
}

/** The name of a pickable item (with the brand for packed foods). */
export function pickableName(item: Pickable): string {
  if (item.kind === "recipe") return item.recipe.name;
  return item.food.name;
}

/** The amount the picker starts with: 1 portion (or 100 g / 100 ml) of a food, 1 serving of a dish. */
export function defaultAmount(item: Pickable): Amount {
  if (item.kind === "recipe") return { unit: item.recipe.servingLabel, quantity: 1 };
  const firstPortion = item.food.portions[0];
  return firstPortion ? { unit: firstPortion[0], quantity: 1 } : { unit: plainUnits(item.food)[0], quantity: 100 };
}

/** An amount of a food in its base unit (grams, or ml for a "per 100 ml" food). Unknown units count as the base unit. */
export function amountInBase(food: Food, amount: Amount): number {
  if (amount.unit === ML && food.base !== ML) return amount.quantity * (food.gramsPerMl ?? 1);
  if (amount.unit === GRAMS || amount.unit === ML) return amount.quantity;
  const portion = food.portions.find(([label]) => label === amount.unit);
  return portion ? portion[1] * amount.quantity : amount.quantity;
}

/** An amount in ml, or null for foods that are not liquid. */
export function amountInMl(food: Food, amount: Amount): number | null {
  const base = amountInBase(food, amount);
  if (food.base === ML) return base;
  return food.gramsPerMl ? base / food.gramsPerMl : null;
}

/** The same amount in another unit: 250 ml of milk -> 258 g. A portion starts again at 1. */
export function convertAmount(food: Food, amount: Amount, unit: string): Amount {
  if (unit !== GRAMS && unit !== ML) return { unit, quantity: 1 };
  const value = unit === ML ? amountInMl(food, amount) : amountInBase(food, amount);
  return { unit, quantity: Math.round(value ?? 0) || 100 };
}

/** The number next to the stepper: "102 g", or "250 ml" for liquids. */
export function amountReading(food: Food, amount: Amount): string {
  const ml = amountInMl(food, amount);
  return ml === null ? fmtG(amountInBase(food, amount)) : `${fmtQty(Math.round(ml))} ml`;
}

/** Nutrients for an amount of a food or dish (not rounded). */
export function amountNutrients(item: Pickable, amount: Amount): Nutrients {
  if (item.kind === "recipe") return scaleNutrients(item.recipe.perServing, amount.quantity);
  return nutrientsForGrams(item.food.per100g, amountInBase(item.food, amount));
}

/** The text shown in the log: "150 g", "200 ml", "1 bowl (150 g)", "2 x medium (110 g)", "2 rotis". */
export function amountLabel(item: Pickable, amount: Amount): string {
  if (item.kind === "recipe") return servingsLabel(amount.quantity, item.recipe.servingLabel);
  if (amount.unit === GRAMS || amount.unit === ML) return `${fmtQty(amount.quantity)} ${amount.unit}`;
  return amount.quantity === 1 ? amount.unit : `${fmtQty(amount.quantity)} x ${amount.unit.replace(/^1 /, "")}`;
}

/** The amount an existing log entry was saved with (older entries may only have grams/servings). */
export function amountFromEntry(entry: LogEntry): Amount {
  if (entry.unit && entry.quantity !== undefined) return { unit: entry.unit, quantity: entry.quantity };
  if (entry.kind === "recipe") return { unit: "serving", quantity: entry.servings ?? 1 };
  return entry.grams === undefined && entry.ml !== undefined
    ? { unit: ML, quantity: entry.ml }
    : { unit: GRAMS, quantity: entry.grams ?? 100 };
}

/** Is this unit still offered for the food? (A portion may have been renamed or removed since.) */
export function hasUnit(food: Food, unit: string): boolean {
  return plainUnits(food).some((u) => u === unit) || food.portions.some(([label]) => label === unit);
}

/** The amount to show when an old entry is opened. If its portion is gone, the same amount in grams (or ml). */
export function amountToEdit(item: Pickable | null, entry: LogEntry): Amount {
  const saved = amountFromEntry(entry);
  if (item?.kind !== "food" || hasUnit(item.food, saved.unit)) return saved;
  const unit = baseUnit(item.food);
  return { unit, quantity: (unit === ML ? entry.ml : entry.grams) ?? 100 };
}

/** Everything needed to save an entry, with a rounded nutrient snapshot. */
export function entryFields(item: Pickable, amount: Amount, date: string, meal: Meal) {
  const base = {
    date,
    meal,
    refId: pickableId(item),
    name: pickableName(item),
    amountLabel: amountLabel(item, amount),
    unit: amount.unit,
    quantity: amount.quantity,
    nutrients: roundNutrients(amountNutrients(item, amount)),
  };
  if (item.kind === "recipe") return { ...base, kind: "recipe" as const, servings: amount.quantity };
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const ml = amountInMl(item.food, amount);
  return {
    ...base,
    kind: "food" as const,
    grams: item.food.base === ML ? undefined : r1(amountInBase(item.food, amount)),
    ml: ml === null ? undefined : r1(ml),
  };
}

/** The short line under an item in lists: "1 bowl · 210 kcal · 12 g protein". */
export function pickableSubtitle(item: Pickable): string {
  if (item.kind === "recipe") {
    const n = item.recipe.perServing;
    return `1 ${item.recipe.servingLabel} · ${Math.round(n.kcal)} kcal · ${Math.round(n.protein)} g protein`;
  }
  return foodSubtitle(item.food);
}

/** The short line under a food: "Milbona · 100 g · 60 kcal · 11 g protein" (100 ml for liquids). */
export function foodSubtitle(food: Food): string {
  const unit = plainUnits(food)[0];
  const n = nutrientsPer100(food, unit);
  const brand = food.brand ? `${food.brand} · ` : "";
  return `${brand}100 ${unit} · ${Math.round(n.kcal)} kcal · ${fmtG(n.protein)} ${text.proteinWord}`;
}

/** The short line in "add food": one normal portion and what it has: "1 bowl (150 g) · 195 kcal · 4 g protein". */
export function portionSubtitle(item: Pickable): string {
  if (item.kind === "recipe" || item.food.portions.length === 0) return pickableSubtitle(item);
  const amount = defaultAmount(item);
  const n = amountNutrients(item, amount);
  const brand = item.food.brand ? `${item.food.brand} · ` : "";
  return `${brand}${amountLabel(item, amount)} · ${Math.round(n.kcal)} kcal · ${fmtG(n.protein)} ${text.proteinWord}`;
}
