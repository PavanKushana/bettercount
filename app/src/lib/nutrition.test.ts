/**
 * nutrition.test.ts - checks the nutrient maths, the date helpers and the search.
 * Run with: npm test
 */
import { describe, expect, it } from "vitest";
import { buildCatalog, BUILTIN_FOODS, BUILTIN_RECIPES } from "./catalog";
import { addDays, formatWeekRange, mealForTime, toDayKey, weekDays, weekStart } from "./dates";
import { addNutrients, nutrientsForGrams, recipeNutrition, roundNutrients, sumNutrients } from "./nutrition";
import { normalize, searchItems } from "./search";
import type { Food, Nutrients, Recipe } from "./types";

const rice: Nutrients = { kcal: 130, protein: 2.7, carbs: 27.8, fat: 0.3, fiber: 0.4, sugar: 0.1, satFat: 0.1, salt: 0 };

describe("nutrient maths", () => {
  it("scales per 100 g to a portion: 150 g rice = 1.5 x the 100 g values", () => {
    const n = nutrientsForGrams(rice, 150);
    expect(n.kcal).toBeCloseTo(195);
    expect(n.protein).toBeCloseTo(4.05);
  });

  it("keeps a missing value missing when scaling, counts it as 0 when adding", () => {
    const noSugar = { ...rice, sugar: null };
    expect(nutrientsForGrams(noSugar, 200).sugar).toBeNull();
    expect(addNutrients(noSugar, rice).sugar).toBeCloseTo(0.1);
  });

  it("adds a list and rounds only at the end", () => {
    const total = sumNutrients([rice, rice, rice]);
    expect(roundNutrients(total)).toMatchObject({ kcal: 390, protein: 8.1, carbs: 83.4 });
  });

  it("one serving of a dish = all ingredients / number of servings", () => {
    const atta: Food = {
      id: "f1", name: "Atta", category: "x", aliases: [], source: { type: "custom" }, portions: [],
      per100g: { kcal: 340, protein: 13, carbs: 61, fat: 2.5, fiber: 11, sugar: null, satFat: null, salt: 0 },
    };
    const recipe: Recipe = {
      id: "r1", name: "Roti", aliases: [], servings: 2, servingLabel: "roti", note: "",
      ingredients: [{ foodId: "f1", grams: 60 }, { foodId: "missing", grams: 5 }],
    };
    const result = recipeNutrition(recipe, new Map([["f1", atta]]));
    // 60 g atta = 204 kcal for the whole pot, 2 rotis -> 102 kcal each
    expect(result.perServing.kcal).toBeCloseTo(102);
    expect(result.missingFoodIds).toEqual(["missing"]);
  });
});

describe("built-in data", () => {
  it("every built-in dish uses foods that exist, with sensible numbers per serving", () => {
    const catalog = buildCatalog([], []);
    for (const r of catalog.recipesById.values()) {
      expect(r.missingFoodIds, r.id).toEqual([]);
      expect(r.perServing.kcal, r.id).toBeGreaterThan(5);
      expect(r.perServing.kcal, r.id).toBeLessThan(1200);
    }
    expect(BUILTIN_RECIPES.length).toBeGreaterThan(20);
  });

  it("every food's calories roughly match its protein, carbs, fat and fibre (label maths)", () => {
    for (const f of BUILTIN_FOODS) {
      const p = f.per100g;
      const fromParts = p.protein * 4 + p.carbs * 4 + p.fat * 9 + (p.fiber ?? 0) * 2;
      // alcohol (beer) and rounding make small differences; anything big would be a data error
      if (f.name === "Beer") continue;
      // spice seeds: USDA works their calories out with its own, lower factors
      const spice = f.category === "nuts" && f.raw;
      expect(Math.abs(fromParts - p.kcal), f.name).toBeLessThan(Math.max(25, p.kcal * (spice ? 0.2 : 0.15)));
    }
  });
});

describe("dates (local time, Monday weeks)", () => {
  it("builds keys from local date parts", () => {
    expect(toDayKey(new Date(2026, 10, 25, 0, 30))).toBe("2026-11-25"); // 00:30 is still the 25th
  });

  it("moves across months and years", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("weeks start on Monday", () => {
    expect(weekStart("2026-11-25")).toBe("2026-11-23"); // Wednesday -> Monday
    expect(weekStart("2026-11-29")).toBe("2026-11-23"); // Sunday belongs to the same week
    expect(weekDays("2026-11-25")).toHaveLength(7);
    expect(formatWeekRange("2026-11-30")).toBe("30 Nov - 6 Dec");
  });

  it("guesses the meal from the time of day", () => {
    expect(mealForTime(new Date(2026, 10, 25, 8))).toBe("breakfast");
    expect(mealForTime(new Date(2026, 10, 25, 13))).toBe("lunch");
    expect(mealForTime(new Date(2026, 10, 25, 17))).toBe("snack");
    expect(mealForTime(new Date(2026, 10, 25, 21))).toBe("dinner");
  });
});

describe("search", () => {
  const catalog = buildCatalog([], []);
  const everything = [...catalog.foods, ...catalog.recipesById.values()]; // also the hidden home dishes: search itself is tested here

  it("normalizes accents and symbols", () => {
    expect(normalize("Käse (Gouda)")).toBe("kase gouda");
    expect(normalize("Süße Kartoffel")).toBe("susse kartoffel");
  });

  it("finds Telugu, Hindi and German names", () => {
    expect(searchItems(everything, "pappu")[0].name).toBe("Pappu / toor dal");
    expect(searchItems(everything, "annam")[0].name).toBe("Rice, white, cooked");
    expect(searchItems(everything, "Hähnchenbrust").map((f) => f.name)).toContain("Chicken breast, raw");
  });

  it("handles plurals and needs every word", () => {
    expect(searchItems(everything, "rotis").map((r) => r.name)).toContain("Roti / chapati");
    expect(searchItems(everything, "chicken biryani")[0].name).toBe("Chicken biryani");
    expect(searchItems(everything, "zzzz")).toEqual([]);
  });
});
