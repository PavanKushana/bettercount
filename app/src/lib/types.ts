/**
 * types.ts - the shapes of all data in the app, in one place.
 *
 * TypeScript "types" are like a form template: they describe which fields an object has.
 * They disappear when the app is built; they only help us catch mistakes while writing code.
 */
import type { HeightUnit, WeightUnit } from "./units";

/** Nutrients for some amount of food. Optional ones are null when the source has no value. */
export interface Nutrients {
  kcal: number;
  protein: number; // g
  carbs: number; // g, EU style: WITHOUT fibre
  fat: number; // g
  fiber: number; // g
  sugar: number | null; // g, total sugars (not only added sugar)
  satFat: number | null; // g, saturated fat
  salt: number | null; // g
  // Vitamins and minerals. They are optional ("?") because not every food has them (some packs list none,
  // and you can type in your own foods without them). Missing (undefined or null) = not known,
  // counted as 0 when adding up, so the app says "about" next to these totals.
  iron?: number | null; // mg
  calcium?: number | null; // mg
  b12?: number | null; // micrograms (µg)
  vitD?: number | null; // micrograms (µg), 1 µg = 40 IU
}

/** A serving size people use at home, e.g. ["1 bowl (150 g)", 150]. */
export type Portion = [label: string, grams: number];

/** Where a food's numbers come from. Shown on the food's detail screen. */
export type FoodSource =
  | { type: "usda"; fdcId: number; description: string }
  | { type: "off"; barcode: string }
  | { type: "custom" };

/** One food (built-in from foods.json, or created by you). Nutrients are per 100 g. */
export interface Food {
  id: string; // "usda-168878", "off-4056489423898" or "my-<uuid>"
  name: string;
  brand?: string;
  category: string;
  aliases: string[]; // other names for search: "annam", "chawal", "reis"
  barcode?: string;
  source: FoodSource;
  per100g: Nutrients;
  portions: Portion[];
  updatedAt?: number; // only on your own foods
}

/** One ingredient of a dish: which food and how many grams (raw, as you put it in the pot). */
export interface RecipeIngredient {
  foodId: string;
  grams: number;
}

/** A home-cooked dish. The whole pot makes `servings` portions of one `servingLabel` each. */
export interface Recipe {
  id: string; // "r-pappu" (built-in) or "myr-<uuid>" (yours)
  name: string;
  aliases: string[];
  servings: number;
  servingLabel: string; // "bowl", "roti", "plate"
  ingredients: RecipeIngredient[];
  note: string;
  basedOn?: string; // id of the built-in dish this was copied from
  updatedAt?: number; // only on your own dishes
}

export type Meal = "breakfast" | "lunch" | "snack" | "dinner";

/** One thing you ate. `nutrients` is a snapshot taken when you logged it, so fixing a food later
 * does not change days that are already logged. */
export interface LogEntry {
  id: string;
  date: string; // local day "YYYY-MM-DD"
  meal: Meal;
  kind: "food" | "recipe";
  refId: string;
  name: string;
  amountLabel: string; // "150 g", "2 rotis"
  unit?: string; // what was picked: "g", a portion label, or the dish's serving label
  quantity?: number; // how many of that unit
  grams?: number; // kind = food
  servings?: number; // kind = recipe
  nutrients: Nutrients;
  createdAt: number;
  updatedAt: number;
}

export type Sex = "male" | "female";
export type Activity = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type Goal = "lose" | "maintain" | "gain";
/**
 * Your own targets. null = use the app's suggestion. Carbs are never set by hand:
 * they always get the calories left over, so the four numbers add up to the calorie target.
 */
export interface TargetOverrides {
  kcal: number | null;
  protein: number | null; // g
  fat: number | null; // g
  fiber: number | null; // g
}

export const NO_OVERRIDES: TargetOverrides = { kcal: null, protein: null, fat: null, fiber: null };

/** What you tell the app about yourself. One row in the database (id "me"). */
export interface Profile {
  id: "me";
  sex: Sex;
  birthYear: number; // the app asks your age and saves the year, so it stays right next year
  heightCm: number; // always stored in cm and kg; heightUnit/weightUnit only change the screen
  weightKg: number;
  heightUnit: HeightUnit;
  weightUnit: WeightUnit;
  activity: Activity;
  goal: Goal;
  rateKgPerWeek: number;
  targets: TargetOverrides;
  acceptedNoticeAt: number;
  updatedAt: number;
}

/** One weight measurement per day. */
export interface WeightEntry {
  date: string; // "YYYY-MM-DD", also the key
  kg: number;
  updatedAt: number;
}

/** The four vitamins and minerals the app tracks. Units: iron and calcium in mg, B12 and vitamin D in µg. */
export interface Micros {
  iron: number; // mg
  calcium: number; // mg
  b12: number; // µg
  vitD: number; // µg
}

/**
 * A supplement you take (a tablet, capsule or drops), typed in from its pack.
 * Only the four tracked vitamins and minerals count; the rest of the pack is ignored.
 * Protein powder is NOT a supplement here: it has calories, so it is a food (Dishes > Whey protein powder).
 */
export interface Supplement {
  id: string; // "sup-<uuid>"
  name: string; // "Vitamin D3 1000 IU (dm Mivolis)"
  doseLabel: string; // "1 tablet", "2 drops"
  perDose: Micros; // what one dose gives (0 for what it does not contain)
  usualDoses: number; // how many doses you take on a normal day (one tap on Today logs this many)
  updatedAt: number;
}

/** One supplement taken on one day. `micros` is a snapshot (doses x perDose), like food entries. */
export interface SupplementLog {
  id: string;
  date: string; // local day "YYYY-MM-DD"
  supplementId: string;
  name: string; // copy of the name, so the day still reads right if the supplement is deleted
  doses: number;
  micros: Micros;
  createdAt: number;
  updatedAt: number;
}

/** How much you drank on one day (one row per day). */
export interface WaterEntry {
  date: string; // "YYYY-MM-DD", also the key
  ml: number;
  updatedAt: number;
}

/** One waist measurement per day. */
export interface WaistEntry {
  date: string; // "YYYY-MM-DD", also the key
  cm: number;
  updatedAt: number;
}

/** A food or dish you starred. */
export interface Favourite {
  refId: string; // the food's or dish's id, also the key
  addedAt: number;
}
