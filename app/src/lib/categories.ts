/**
 * categories.ts - the food categories, in the order the library shows them.
 *
 * A food stores the id ("fruits"), the screen shows the word from text.ts. Own foods saved before this list
 * existed have the old English words, so categoryOf() translates those.
 */
import { text } from "./text";

export type CategoryId = keyof typeof text.categories;

export const CATEGORY_IDS = Object.keys(text.categories) as CategoryId[];

/** Old category words -> new ids. The mixed old groups go to their biggest part; Edit can move a food. */
const OLD_NAMES: Record<string, CategoryId> = {
  "Grains & breads": "grains",
  "Dals & legumes": "beans",
  Vegetables: "vegetables",
  Fruits: "fruits",
  "Dairy & eggs": "dairy",
  "Meat & fish": "meat",
  "Nuts & seeds": "nuts",
  "Oils & fats": "oils",
  "Sweets, snacks & drinks": "snacks",
  "My foods": "other",
};

/** The category id for a stored value: an id, an old word, or anything else ("other"). */
export function categoryOf(stored: string): CategoryId {
  const known = CATEGORY_IDS.find((id) => id === stored);
  return known ?? OLD_NAMES[stored] ?? "other";
}

/** The word people see. */
export function categoryLabel(stored: string): string {
  return text.categories[categoryOf(stored)];
}
