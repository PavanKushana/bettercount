/**
 * amount.ts - "how much did you eat?" maths, shared by the Add and Edit screens.
 *
 * A food can be measured in grams or in one of its portions ("1 bowl (150 g)").
 * A dish is measured in servings ("2 rotis", "1.5 bowls").
 */
import type { RecipeWithNutrition } from "./catalog";
import { servingsLabel, fmtQty } from "./format";
import { nutrientsForGrams, roundNutrients, scaleNutrients } from "./nutrition";
import type { Food, LogEntry, Meal, Nutrients } from "./types";

/** Something you can log: a food or a dish. */
export type Pickable = { kind: "food"; food: Food } | { kind: "recipe"; recipe: RecipeWithNutrition };

/** An amount: a unit ("g", a portion label or a serving label) and how many of it. */
export interface Amount {
  unit: string;
  quantity: number;
}

export const GRAMS = "g";

/** Serving labels you count one by one (2 rotis, 3 idlis). Everything else (bowl, plate, cup) goes in halves. */
const COUNTABLE = ["roti", "chapati", "dosa", "idli", "pesarattu", "omelette", "egg", "piece", "slice", "biscuit", "laddu", "vada", "puri", "paratha"];

/** How much the + and - buttons change a dish amount: 1 for countable things, 0.5 for bowls and plates. */
export function servingStep(servingLabel: string): number {
  return COUNTABLE.includes(servingLabel.trim().toLowerCase()) ? 1 : 0.5;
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

/** The amount the picker starts with: 1 portion (or 100 g) of a food, 1 serving of a dish. */
export function defaultAmount(item: Pickable): Amount {
  if (item.kind === "recipe") return { unit: item.recipe.servingLabel, quantity: 1 };
  const firstPortion = item.food.portions[0];
  return firstPortion ? { unit: firstPortion[0], quantity: 1 } : { unit: GRAMS, quantity: 100 };
}

/** Grams for an amount of a food. Unknown units count as grams. */
export function amountGrams(food: Food, amount: Amount): number {
  if (amount.unit === GRAMS) return amount.quantity;
  const portion = food.portions.find(([label]) => label === amount.unit);
  return portion ? portion[1] * amount.quantity : amount.quantity;
}

/** Nutrients for an amount of a food or dish (not rounded). */
export function amountNutrients(item: Pickable, amount: Amount): Nutrients {
  if (item.kind === "recipe") return scaleNutrients(item.recipe.perServing, amount.quantity);
  return nutrientsForGrams(item.food.per100g, amountGrams(item.food, amount));
}

/** The text shown in the log: "150 g", "1 bowl (150 g)", "2 x 1 medium (110 g)", "2 rotis". */
export function amountLabel(item: Pickable, amount: Amount): string {
  if (item.kind === "recipe") return servingsLabel(amount.quantity, item.recipe.servingLabel);
  if (amount.unit === GRAMS) return `${fmtQty(amount.quantity)} g`;
  return amount.quantity === 1 ? amount.unit : `${fmtQty(amount.quantity)} x ${amount.unit}`;
}

/** The amount an existing log entry was saved with (older entries may only have grams/servings). */
export function amountFromEntry(entry: LogEntry): Amount {
  if (entry.unit && entry.quantity !== undefined) return { unit: entry.unit, quantity: entry.quantity };
  if (entry.kind === "recipe") return { unit: "serving", quantity: entry.servings ?? 1 };
  return { unit: GRAMS, quantity: entry.grams ?? 100 };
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
  return item.kind === "recipe"
    ? { ...base, kind: "recipe" as const, servings: amount.quantity }
    : { ...base, kind: "food" as const, grams: Math.round(amountGrams(item.food, amount) * 10) / 10 };
}

/** The short line under an item in lists: "1 bowl · 210 kcal · 12 g protein". */
export function pickableSubtitle(item: Pickable): string {
  if (item.kind === "recipe") {
    const n = item.recipe.perServing;
    return `1 ${item.recipe.servingLabel} · ${Math.round(n.kcal)} kcal · ${Math.round(n.protein)} g protein`;
  }
  const n = item.food.per100g;
  const brand = item.food.brand ? `${item.food.brand} · ` : "";
  return `${brand}100 g · ${Math.round(n.kcal)} kcal · ${n.protein} g protein`;
}
