/**
 * catalog.ts - the list of everything you can log: built-in foods and dishes (shipped with the app)
 * plus your own (from the database).
 *
 * The built-in files are plain JSON in src/data/. Vite turns them into JavaScript at build time,
 * so they work offline and need no server.
 */
import builtinFoodsJson from "../data/foods.json";
import builtinRecipesJson from "../data/recipes.json";
import { recipeNutrition } from "./nutrition";
import type { Food, Nutrients, Recipe } from "./types";

export const BUILTIN_FOODS = builtinFoodsJson as Food[];
export const BUILTIN_RECIPES = builtinRecipesJson as Recipe[];

/** Food categories in the order the library shows them. */
export const FOOD_CATEGORIES = [
  "Grains & breads",
  "Dals & legumes",
  "Vegetables",
  "Fruits",
  "Dairy & eggs",
  "Meat & fish",
  "Nuts & seeds",
  "Oils & fats",
  "Sweets, snacks & drinks",
  "My foods",
];

/** True for dishes and foods you made yourself (they can be edited and deleted). */
export function isCustomId(id: string): boolean {
  return id.startsWith("my-") || id.startsWith("myr-");
}

/** A dish together with its worked-out nutrition per serving (ready for the screens). */
export interface RecipeWithNutrition extends Recipe {
  perServing: Nutrients;
  missingFoodIds: string[];
}

/** Everything in one object, built once per change of your own foods/dishes. */
export interface Catalog {
  foods: Food[];
  recipes: RecipeWithNutrition[];
  foodsById: Map<string, Food>;
  recipesById: Map<string, RecipeWithNutrition>;
}

/** Joins built-in and custom items and works out every dish's nutrition. */
export function buildCatalog(customFoods: Food[], customRecipes: Recipe[]): Catalog {
  const foods = [...BUILTIN_FOODS, ...customFoods];
  const foodsById = new Map(foods.map((f) => [f.id, f]));
  const recipes = [...BUILTIN_RECIPES, ...customRecipes].map((r) => {
    const { perServing, missingFoodIds } = recipeNutrition(r, foodsById);
    return { ...r, perServing, missingFoodIds };
  });
  const recipesById = new Map(recipes.map((r) => [r.id, r]));
  return { foods, recipes, foodsById, recipesById };
}
