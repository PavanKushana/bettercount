/**
 * amount.test.ts - checks the "how much did you eat" maths and the checks on a typed-in food label.
 * Run with: npm test
 */
import { describe, expect, it } from "vitest";
import { checkFoodValues } from "../screens/FoodForm";
import { amountGrams, amountLabel, defaultAmount, entryFields, servingStep, type Pickable } from "./amount";
import { buildCatalog } from "./catalog";

const catalog = buildCatalog([], []);
const rice: Pickable = { kind: "food", food: catalog.foodsById.get("usda-168878")! };
const roti: Pickable = { kind: "recipe", recipe: catalog.recipesById.get("r-roti")! };
const pappu: Pickable = { kind: "recipe", recipe: catalog.recipesById.get("r-pappu")! };

describe("amounts", () => {
  it("starts with the first home portion of a food, or 1 serving of a dish", () => {
    expect(defaultAmount(rice)).toEqual({ unit: "1 bowl (150 g)", quantity: 1 });
    expect(defaultAmount(roti)).toEqual({ unit: "roti", quantity: 1 });
  });

  it("turns portions into grams", () => {
    if (rice.kind !== "food") throw new Error("rice should be a food");
    expect(amountGrams(rice.food, { unit: "1 bowl (150 g)", quantity: 2 })).toBe(300);
    expect(amountGrams(rice.food, { unit: "g", quantity: 80 })).toBe(80);
  });

  it("writes readable labels", () => {
    expect(amountLabel(roti, { unit: "roti", quantity: 3 })).toBe("3 rotis");
    expect(amountLabel(pappu, { unit: "bowl", quantity: 1.5 })).toBe("1.5 bowls");
    expect(amountLabel(rice, { unit: "g", quantity: 120 })).toBe("120 g");
    expect(amountLabel(rice, { unit: "1 bowl (150 g)", quantity: 2 })).toBe("2 x 1 bowl (150 g)");
  });

  it("counts rotis one by one but bowls in halves", () => {
    expect(servingStep("roti")).toBe(1);
    expect(servingStep("idli")).toBe(1);
    expect(servingStep("bowl")).toBe(0.5);
  });

  it("builds a log entry with a rounded nutrient snapshot", () => {
    const e = entryFields(roti, { unit: "roti", quantity: 2 }, "2026-11-25", "lunch");
    // 1 roti = 30 g atta; 2 rotis = 60 g atta at 340 kcal per 100 g (USDA whole wheat flour) = about 204 kcal
    expect(e.kind).toBe("recipe");
    expect(e.amountLabel).toBe("2 rotis");
    expect(e.nutrients.kcal).toBe(Math.round(e.nutrients.kcal));
    expect(e.nutrients.kcal).toBeGreaterThan(180);
    expect(e.nutrients.kcal).toBeLessThan(230);
  });
});

describe("typed-in food label checks", () => {
  const good = { kcal: 372, protein: 13.5, carbs: 58.7, fat: 7, fiber: 10, sugar: 0.7, satFat: 1.3, salt: 0.02 };

  it("accepts a real oat label (Haferflocken)", () => {
    expect(checkFoodValues("Haferflocken", good)).toEqual({ errors: [], warning: null });
  });

  it("refuses missing or impossible numbers", () => {
    expect(checkFoodValues("", good).errors).toContain("Give the food a name.");
    expect(checkFoodValues("x", { ...good, protein: null }).errors.length).toBe(1);
    expect(checkFoodValues("x", { ...good, sugar: 70 }).errors.length).toBe(1); // more sugar than carbs
    expect(checkFoodValues("x", { ...good, kcal: 950 }).errors.length).toBe(1);
  });

  it("only warns when the calories do not match the label maths", () => {
    const r = checkFoodValues("x", { ...good, kcal: 150 });
    expect(r.errors).toEqual([]);
    expect(r.warning).toContain("label maths");
  });
});
