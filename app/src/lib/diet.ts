/**
 * diet.ts - vegetarian and vegan filters.
 *
 * Every food has ONE diet tag; the filters are just rules over that tag, so there is one list, not three.
 * Vegetarian includes eggs (that is how Europe uses the word), with a "no eggs" switch.
 * "unknown" never passes a filter: the app must not promise something it does not know.
 */
import type { Diet, Food, Recipe } from "./types";

export const DIETS: Diet[] = ["vegan", "vegetarian", "egg", "fish", "meat", "unknown"];

export interface DietFilter {
  show: "all" | "vegetarian" | "vegan";
  noEggs: boolean; // only used with "vegetarian"
}

export const NO_FILTER: DietFilter = { show: "all", noEggs: false };

/** Does a food or dish with this tag pass the filter? */
export function matchesDiet(diet: Diet | undefined, filter: DietFilter): boolean {
  if (filter.show === "all") return true;
  if (diet === "vegan") return true;
  if (filter.show === "vegan") return false;
  return diet === "vegetarian" || (diet === "egg" && !filter.noEggs);
}

/** Which tag wins when foods are cooked together: the first one in this list that is in the pot. */
const STRONGEST_FIRST: Diet[] = ["meat", "fish", "unknown", "egg", "vegetarian", "vegan"];

/** The tag of a dish, from its ingredients. A deleted ingredient could be anything, so it is "unknown". */
export function dishDiet(recipe: Recipe, foodsById: Map<string, Food>): Diet {
  const tags = new Set(recipe.ingredients.map((i) => foodsById.get(i.foodId)?.diet ?? "unknown"));
  return STRONGEST_FIRST.find((d) => tags.has(d)) ?? "unknown";
}

// ---------- remembering the choice (a convenience of this phone, like light/dark) ----------

const KEY = "gramometer-diet";

/** The saved filter, or no filter. */
export function getDietFilter(): DietFilter {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<DietFilter> | null;
    const show = saved?.show === "vegetarian" || saved?.show === "vegan" ? saved.show : "all";
    return { show, noEggs: saved?.noEggs === true };
  } catch {
    return NO_FILTER;
  }
}

/** Saves the filter for the next visit. */
export function setDietFilter(filter: DietFilter): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(filter));
  } catch {
    // storage blocked: the filter still works until the screen closes
  }
}
