/**
 * nuts.ts - the nuts and seeds screen: which ones there are, what a spoon, a handful or a piece weighs,
 * the extra nutrients the source has for them, the ranking, and the safety notes.
 *
 * The weights and extras come from data/nuts.json, which tools/build_food_db.py builds from the USDA files.
 * The nutrients of the food itself (calories, protein, ...) come from the normal food list, so a food you
 * changed with "Edit" counts with your numbers here too.
 */
import nutsJson from "../data/nuts.json";
import type { Amount } from "./amount";
import { nutrientsForGrams } from "./nutrition";
import type { SourceId } from "./sources";
import type { Food } from "./types";

export type NutGroup = "seeds" | "nuts" | "butters" | "spices";
/** Where the spoon weight comes from: the food's own USDA rows, a twin food, the USDA survey data, or our estimate. */
export type SpoonSource = "usda" | "twin" | "fndds" | "own";
export type ExtraKey = "magnesium" | "zinc" | "vitE" | "omega3";

/** One kind of a nut: raw or roasted, whole or ground. */
export interface NutVariant {
  label: string;
  foodId: string;
  tsp: number; // grams of a level teaspoon
  tbsp: number; // grams of a level tablespoon
  spoonFrom: SpoonSource;
  piece?: { one: string; many: string; grams: number }; // "almond", "almonds", 1.2 g each
  extras: Record<ExtraKey, number | null>; // per 100 g: mg, omega-3 in g. null = not known
  omega3All?: boolean; // the source lists all 18:3 fats together, so a small part may not be omega-3
}

export interface NutItem {
  art: string; // the drawing, see pictures/nutDrawings.ts
  name: string;
  group: NutGroup;
  variants: NutVariant[];
}

export const NUTS = nutsJson as NutItem[];

/** The drawing of a food in lists, or undefined when it has none. */
const ART_BY_FOOD = new Map(NUTS.flatMap((n) => n.variants.map((v) => [v.foodId, n.art] as const)));
export function artOfFood(foodId: string): string | undefined {
  return ART_BY_FOOD.get(foodId);
}

// ---------- amounts ----------

/** A handful is the same 30 g as in the rest of the app. */
export const HANDFUL_GRAMS = 30;

export type MeasureId = "tsp" | "tbsp" | "piece" | "handful" | "100";

export interface Measure {
  id: MeasureId;
  label: string; // "1 tbsp"
  grams: number;
}

/** Pieces this small are not counted one by one (a pine nut weighs 0.17 g). */
const SMALLEST_PIECE = 0.3;

/** "10 almonds" for small pieces, "1 nut" for big ones. */
function pieceMeasure(v: NutVariant): Measure | null {
  if (!v.piece || v.piece.grams < SMALLEST_PIECE) return null;
  const n = v.piece.grams < 3 ? 10 : 1;
  return { id: "piece", label: `${n} ${n === 1 ? v.piece.one : v.piece.many}`, grams: Math.round(n * v.piece.grams * 10) / 10 };
}

/** The amounts offered for one kind, smallest idea first. Nuts are counted, seeds go by the spoon. */
export function measuresOf(item: NutItem, v: NutVariant): Measure[] {
  const tsp: Measure = { id: "tsp", label: "1 tsp", grams: v.tsp };
  const tbsp: Measure = { id: "tbsp", label: "1 tbsp", grams: v.tbsp };
  const handful: Measure = { id: "handful", label: "1 handful", grams: HANDFUL_GRAMS };
  const hundred: Measure = { id: "100", label: "100 g", grams: 100 };
  if (item.group === "seeds") return [tsp, tbsp, handful, hundred];
  if (item.group === "nuts") {
    const piece = pieceMeasure(v);
    return piece ? [piece, tbsp, handful, hundred] : [tbsp, handful, hundred];
  }
  return [tsp, tbsp, hundred];
}

/** The amount the screen starts with: a spoon of seeds, spices and butters, a handful of nuts. */
export function startGrams(item: NutItem, v: NutVariant): number {
  if (item.group === "nuts") return HANDFUL_GRAMS;
  return item.group === "spices" ? v.tsp : v.tbsp;
}

/** "about 25 almonds" for an amount, or null when pieces are not counted. */
export function piecesText(v: NutVariant, grams: number): string | null {
  if (!v.piece || v.piece.grams < SMALLEST_PIECE) return null;
  const n = Math.round(grams / v.piece.grams);
  return n < 1 ? null : `about ${n} ${n === 1 ? v.piece.one : v.piece.many}`;
}

/** The amount to log: one of the food's own sizes when it is exactly that, otherwise grams. */
export function logAmount(food: Food, grams: number): Amount {
  const size = food.portions.find(([, g]) => Math.abs(g - grams) < 0.05);
  return size ? { unit: size[0], quantity: 1 } : { unit: "g", quantity: Math.round(grams * 10) / 10 };
}

// ---------- the drawn plate ----------

/** At most this many are drawn, so old phones keep up. */
export const MAX_DRAWN = 220;

/** How many grams one drawn nut stands for: a real piece where we know its weight, otherwise a small round number. */
export function gramsPerDrawn(item: NutItem, v: NutVariant): number {
  if (v.piece && v.piece.grams >= 0.5) return v.piece.grams;
  if (item.group === "butters") return v.tsp;
  return item.art === "cashew" || item.art === "mixed" || item.art === "peanut" || item.art === "coconut" ? 1 : 0.5;
}

/** The number of drawn nuts for an amount, always at least one. */
export function drawnCount(item: NutItem, v: NutVariant, grams: number): number {
  return Math.min(MAX_DRAWN, Math.max(1, Math.round(grams / gramsPerDrawn(item, v))));
}

// ---------- numbers and ranking ----------

export type NutKey = "protein" | "fiber" | "omega3" | "iron" | "calcium" | "magnesium" | "zinc" | "vitE" | "fat" | "kcal";

export const NUT_KEYS: { key: NutKey; label: string; unit: string }[] = [
  { key: "protein", label: "Protein", unit: "g" },
  { key: "fiber", label: "Fibre", unit: "g" },
  { key: "omega3", label: "Omega-3", unit: "g" },
  { key: "iron", label: "Iron", unit: "mg" },
  { key: "calcium", label: "Calcium", unit: "mg" },
  { key: "magnesium", label: "Magnesium", unit: "mg" },
  { key: "zinc", label: "Zinc", unit: "mg" },
  { key: "vitE", label: "Vitamin E", unit: "mg" },
  { key: "fat", label: "Fat", unit: "g" },
  { key: "kcal", label: "Calories", unit: "kcal" },
];

/** One value for an amount of a nut. null = the source has no number. */
export function nutValue(v: NutVariant, food: Food, key: NutKey, grams: number): number | null {
  if (key === "magnesium" || key === "zinc" || key === "vitE" || key === "omega3") {
    const per100 = v.extras[key];
    return per100 === null ? null : (per100 * grams) / 100;
  }
  return nutrientsForGrams(food.per100g, grams)[key] ?? null;
}

/** "5.2", "0.04", "335": as many decimals as the size of the number needs. */
export function fmtNutValue(value: number): string {
  if (value === 0) return "0";
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : value >= 1 ? 1 : 2;
  return value.toLocaleString("en-GB", { maximumFractionDigits: digits });
}

export interface RankRow {
  item: NutItem;
  variant: NutVariant;
  grams: number;
  value: number;
}

/** The amounts people can compare by. Pieces are left out: an almond and a Brazil nut are not the same size. */
export type CompareBy = "tbsp" | "handful" | "100";

/** The first kind of every nut, best first. Nuts without a number are counted in `unknown`. */
export function ranking(items: NutItem[], foodsById: Map<string, Food>, key: NutKey, by: CompareBy): { rows: RankRow[]; unknown: number } {
  const rows: RankRow[] = [];
  let unknown = 0;
  for (const item of items) {
    const variant = item.variants[0];
    const food = foodsById.get(variant.foodId);
    if (!food) continue;
    const grams = by === "tbsp" ? variant.tbsp : by === "handful" ? HANDFUL_GRAMS : 100;
    const value = nutValue(variant, food, key, grams);
    if (value === null) unknown += 1;
    else rows.push({ item, variant, grams, value });
  }
  rows.sort((a, b) => b.value - a.value || a.item.name.localeCompare(b.item.name));
  return { rows, unknown };
}

// ---------- good to know ----------

export interface NutNote {
  text: string;
  source: SourceId;
}

/** The EU allergen a nut belongs to (Regulation (EU) 1169/2011, Annex II names these eight tree nuts). */
const ALLERGEN: Record<string, string> = {
  almond: "almonds (tree nuts)",
  almondbutter: "almonds (tree nuts)",
  cashew: "cashews (tree nuts)",
  cashewbutter: "cashews (tree nuts)",
  walnut: "walnuts (tree nuts)",
  hazelnut: "hazelnuts (tree nuts)",
  pistachio: "pistachios (tree nuts)",
  pecan: "pecans (tree nuts)",
  brazil: "Brazil nuts (tree nuts)",
  macadamia: "macadamia nuts (tree nuts)",
  peanut: "peanuts",
  peanutbutter: "peanuts",
  mixed: "peanuts and tree nuts",
  sesame: "sesame",
  tahini: "sesame",
  mustard: "mustard",
};

/** What people should know about this one: official advice and allergens, each with its source. */
export function notesFor(item: NutItem): NutNote[] {
  const notes: NutNote[] = [];
  if (item.art === "brazil") {
    notes.push({
      text: "Children, teenagers, and women who are pregnant or breastfeeding should rather not eat Brazil nuts: the trees take up radium from the soil. A moderate amount is fine for other adults.",
      source: "bfsBrazil",
    });
    notes.push({ text: "The DGE says only 1 to 2 Brazil nuts a day.", source: "dgeNuts" });
  }
  if (item.art === "flax") {
    notes.push({
      text: "Ground and raw: up to 15 to 20 g a day is fine for adults, that is 2 to 3 level tablespoons. Toddlers should not get it, children from 4 years at most 4 g a day.",
      source: "bfrFlax",
    });
  }
  if (item.group === "nuts" && item.art !== "brazil" && item.art !== "coconut" && item.art !== "chestnut") {
    notes.push({ text: "The DGE advises a small handful of nuts every day.", source: "dgeNuts" });
  }
  if (ALLERGEN[item.art]) notes.push({ text: `Allergen: ${ALLERGEN[item.art]}.`, source: "euLabel" });
  return notes;
}

/** Says where the spoon weight comes from, in words. */
export function spoonText(v: NutVariant): string {
  if (v.spoonFrom === "own") return "A level spoon, our own estimate.";
  if (v.spoonFrom === "fndds") return "A level spoon: 1 cup weighs 168 g in the USDA survey data, and a cup is 16 tablespoons.";
  if (v.spoonFrom === "twin") return "A level spoon, taken from the roasted ones (USDA has no spoon for the raw ones).";
  return "A level spoon, from the USDA portion table. A heaped spoon holds more.";
}
