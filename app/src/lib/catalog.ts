/**
 * catalog.ts - the list of everything you can log: built-in foods and dishes (shipped with the app)
 * plus your own and your changes to built-in foods (from the database).
 *
 * The built-in files are plain JSON in src/data/. Vite turns them into JavaScript at build time,
 * so they work offline and need no server.
 */
import builtinFoodsJson from "../data/foods.json";
import builtinRecipesJson from "../data/recipes.json";
import { categoryOf } from "./categories";
import { dishDiet } from "./diet";
import { applyEdit } from "./foodEdits";
import { recipeNutrition } from "./nutrition";
import type { Diet, Food, FoodEdit, Nutrients, Recipe } from "./types";

export const BUILTIN_FOODS = builtinFoodsJson as Food[];
export const BUILTIN_RECIPES = builtinRecipesJson as Recipe[];

const ORIGINALS = new Map(BUILTIN_FOODS.map((f) => [f.id, f]));

/** A built-in food as it was shipped, without your changes. */
export function originalFood(id: string): Food | undefined {
  return ORIGINALS.get(id);
}

/** True for dishes and foods you made yourself (they can be deleted; a built-in food can only be reset). */
export function isCustomId(id: string): boolean {
  return id.startsWith("my-") || id.startsWith("myr-");
}

/** A dish together with its worked-out nutrition per serving (ready for the screens). */
export interface RecipeWithNutrition extends Recipe {
  perServing: Nutrients;
  missingFoodIds: string[];
  diet: Diet; // worked out from the ingredients
}

/** Everything in one object, built once per change of your own foods/dishes. */
export interface Catalog {
  foods: Food[]; // what the lists and the search show: without retired foods
  recipes: RecipeWithNutrition[]; // your own dishes (the built-in home dishes are hidden for now)
  foodsById: Map<string, Food>; // all of them, so a dish with a retired food still works
  recipesById: Map<string, RecipeWithNutrition>; // all of them, so old days, favourites and saved meals still find a hidden dish
}

/** Joins built-in and custom items, puts your changes on top and works out every dish's nutrition and diet. */
export function buildCatalog(customFoods: Food[], customRecipes: Recipe[], edits: FoodEdit[] = [], builtin: Food[] = BUILTIN_FOODS): Catalog {
  const editsById = new Map(edits.map((e) => [e.id, e]));
  const all = [
    ...builtin.map((f) => {
      const edit = editsById.get(f.id);
      return edit ? applyEdit(f, edit) : f;
    }),
    ...customFoods.map((f) => ({ ...f, category: categoryOf(f.category) })),
  ];
  const foods = all.filter((f) => !f.retired);
  const foodsById = new Map(all.map((f) => [f.id, f]));
  const allRecipes = [...BUILTIN_RECIPES, ...customRecipes].map((r) => {
    const { perServing, missingFoodIds } = recipeNutrition(r, foodsById);
    return { ...r, perServing, missingFoodIds, diet: dishDiet(r, foodsById) };
  });
  const recipesById = new Map(allRecipes.map((r) => [r.id, r]));
  const recipes = allRecipes.filter((r) => isCustomId(r.id));
  return { foods, recipes, foodsById, recipesById };
}
