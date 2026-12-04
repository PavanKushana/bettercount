/**
 * water.test.ts - which logged drinks fill the water glasses, and the size of one tap.
 */
import { beforeEach, describe, expect, it } from "vitest";
import foodsJson from "../data/foods.json";
import type { Food, LogEntry } from "./types";
import { countsAsWater, getTapSize, setTapSize, waterFromFood } from "./water";

const FOODS = foodsJson as Food[];
const byName = (name: string) => {
  const food = FOODS.find((f) => f.name === name);
  if (!food) throw new Error(`no food ${name}`);
  return food;
};

/** A logged food with an amount in ml. */
function drink(food: Food, ml: number): LogEntry {
  const n = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, satFat: 0, salt: 0 };
  return { id: `${food.id}-${ml}`, date: "2026-12-03", meal: "lunch", kind: "food", refId: food.id, name: food.name, amountLabel: `${ml} ml`, ml, nutrients: n, createdAt: 1, updatedAt: 1 };
}

describe("countsAsWater", () => {
  it("counts juice, cola, milk, tea, coffee and plant drinks", () => {
    for (const name of ["Orange juice", "Cola", "Water, tap", "Milk, whole", "Buttermilk", "Black tea, no milk", "Coffee, black", "Soy milk, original"]) {
      expect(countsAsWater(byName(name)), name).toBe(true);
    }
  });

  it("does not count alcohol, cream, oil or solid food", () => {
    for (const name of ["Beer", "Whipping cream (36% fat)", "Olive oil", "Lemon juice", "Banana", "Coconut milk, canned"]) {
      expect(countsAsWater(byName(name)), name).toBe(false);
    }
  });

  it("knows alcohol-free beer and German words, also in your own drinks", () => {
    const own = (name: string): Food => ({ ...byName("Cola"), id: `my-${name}`, name, base: "ml", gramsPerMl: undefined });
    expect(countsAsWater(own("Beer, alcohol-free"))).toBe(true);
    expect(countsAsWater(own("Pils alkoholfrei"))).toBe(true);
    expect(countsAsWater(own("Radler"))).toBe(false);
    expect(countsAsWater(own("Rotwein"))).toBe(false);
  });
});

describe("waterFromFood", () => {
  it("adds up the ml of the drinks that count, and nothing else", () => {
    const foodsById = new Map(FOODS.map((f) => [f.id, f]));
    const day = [drink(byName("Orange juice"), 250), drink(byName("Beer"), 500), drink(byName("Milk, whole"), 200)];
    expect(waterFromFood(day, foodsById)).toBe(450);
    expect(waterFromFood([], foodsById)).toBe(0);
  });
});

describe("the size of one tap", () => {
  beforeEach(() => localStorage.clear());

  it("starts with a glass and remembers the last size", () => {
    expect(getTapSize()).toBe(250);
    setTapSize(500);
    expect(getTapSize()).toBe(500);
  });

  it("ignores a size that is not offered", () => {
    localStorage.setItem("gramometer-glass", "333");
    expect(getTapSize()).toBe(250);
  });
});
