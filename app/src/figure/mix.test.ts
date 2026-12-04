/**
 * mix.test.ts - checks where the calories of a food come from, and the slices of a day.
 * Run with: npm test
 */
import { describe, expect, it } from "vitest";
import { BUILTIN_FOODS } from "../lib/catalog";
import { quickNutrients } from "../lib/quick";
import type { LogEntry, Meal, Nutrients } from "../lib/types";
import { daySlices, energyMix, kindsOfDay, KINDS, sliceCounts, splitSlices } from "./mix";

const food = (name: string) => BUILTIN_FOODS.find((f) => f.name === name)!.per100g;

/** A log entry with these nutrients. */
function entry(id: string, meal: Meal, nutrients: Nutrients, createdAt = 1): LogEntry {
  return { id, date: "2026-12-01", meal, kind: "food", refId: "x", name: id, amountLabel: "", nutrients, createdAt, updatedAt: 1 };
}

describe("planned food on the figure", () => {
  const n = food("Rice, white, cooked");
  const eaten = entry("eaten", "lunch", { ...n, kcal: 500 });
  const later = entry("later", "dinner", { ...n, kcal: 300 });

  it("comes after everything eaten, marked as planned, and the count still fits the calories", () => {
    const list = daySlices([eaten], 2000, "eaten", [later]);
    expect(list).toHaveLength(40); // 800 kcal of 2,000 = 40 slices
    expect(list.slice(0, 25).every((s) => !s.planned && s.food === "eaten")).toBe(true);
    expect(list.slice(25).every((s) => s.planned && s.food === "later")).toBe(true);
  });

  it("stays at the end when the eaten slices are sorted by nutrient, and keeps its keys when ticked", () => {
    const sorted = daySlices([eaten], 2000, "nutrient", [later]);
    expect(sorted.slice(25).every((s) => s.planned)).toBe(true);
    const ticked = daySlices([eaten, { ...later, createdAt: 2 }], 2000);
    expect(ticked.filter((s) => s.food === "later").map((s) => s.key)).toEqual(sorted.slice(25).map((s) => s.key));
  });
});

describe("splitting slices", () => {
  it("always adds up to the count", () => {
    for (const count of [1, 7, 10, 100]) {
      expect(splitSlices([1, 1, 1], count).reduce((a, b) => a + b)).toBe(count);
      expect(splitSlices([0.3, 12, 88.1, 4], count).reduce((a, b) => a + b)).toBe(count);
    }
  });

  it("gives nothing to empty parts, and copes with nothing at all", () => {
    expect(splitSlices([0, 5, 0], 9)).toEqual([0, 9, 0]);
    expect(splitSlices([0, 0], 9)).toEqual([0, 0]);
    expect(splitSlices([], 9)).toEqual([]);
  });
});

describe("where the calories come from", () => {
  it("adds up to the food's own calories for every built-in food", () => {
    for (const f of BUILTIN_FOODS) {
      const mix = energyMix(f.per100g);
      const sum = KINDS.reduce((s, k) => s + mix[k], 0);
      expect(sum, f.name).toBeCloseTo(f.per100g.kcal, 6);
      for (const k of KINDS) expect(mix[k], `${f.name} ${k}`).toBeGreaterThanOrEqual(0);
    }
  });

  it("uses 4, 4, 9 and 2 kcal per gram", () => {
    const mix = energyMix({ kcal: 4 + 4 + 9 + 2, protein: 1, carbs: 1, fat: 1, fiber: 1 });
    expect(mix).toEqual({ protein: 4, fiber: 2, carbs: 4, fat: 9, other: 0 });
  });

  it("oil is fat, sugar is carbs, and beer has calories from alcohol that nothing else explains", () => {
    expect(energyMix(food("Olive oil")).fat).toBeCloseTo(food("Olive oil").kcal);
    expect(energyMix(food("Sugar")).carbs).toBeCloseTo(food("Sugar").kcal);
    expect(energyMix(food("Beer")).other / food("Beer").kcal).toBeGreaterThan(0.5);
    expect(energyMix(food("Lentils, cooked")).other).toBe(0);
    expect(energyMix(food("Water, tap"))).toEqual({ protein: 0, fiber: 0, carbs: 0, fat: 0, other: 0 });
  });

  it("a quick entry without details stays 'other'", () => {
    expect(energyMix(quickNutrients(700, null)).other).toBe(700);
    expect(energyMix(quickNutrients(700, 30))).toMatchObject({ protein: 120, other: 580 });
  });

  it("unknown fibre counts as no slices, not as an error", () => {
    expect(sliceCounts({ ...food("Lentils, cooked"), fiber: null }, 10).reduce((a, b) => a + b)).toBe(10);
  });
});

describe("the slices of a day", () => {
  const rice = { ...food("Rice, white, cooked"), kcal: 195 };
  const oil = { ...food("Olive oil"), kcal: 44 };
  const TARGET = 2000; // one slice is 20 kcal

  it("has one slice for every 1% of the target, also with small foods", () => {
    const entries = Array.from({ length: 9 }, (_, i) => entry(`o${i}`, "lunch", { ...oil, kcal: 8 }, i));
    expect(daySlices(entries, TARGET)).toHaveLength(4); // 9 x 8 = 72 kcal
    expect(daySlices([entry("a", "lunch", rice), entry("b", "dinner", oil, 2)], TARGET)).toHaveLength(12); // 239 kcal
    expect(daySlices([entry("a", "lunch", { ...rice, kcal: 2000 })], TARGET)).toHaveLength(100);
    expect(daySlices([entry("a", "lunch", { ...rice, kcal: 2300 })], TARGET)).toHaveLength(115); // the hat
    expect(daySlices([], TARGET)).toEqual([]);
  });

  it("does not break without a target", () => {
    expect(daySlices([], 0)).toEqual([]);
  });

  it("keeps its keys when another food is added, so the slices can fly", () => {
    const one = daySlices([entry("a", "lunch", rice, 1)], TARGET);
    const two = daySlices([entry("a", "lunch", rice, 1), entry("b", "dinner", oil, 2)], TARGET);
    expect(two.slice(0, one.length).map((s) => s.key)).toEqual(one.map((s) => s.key));
    expect(new Set(two.map((s) => s.key)).size).toBe(two.length);
  });

  it("as eaten: breakfast at the feet, also when it was logged last", () => {
    const list = daySlices([entry("d", "dinner", oil, 1), entry("b", "breakfast", rice, 2), entry("s", "snack", oil, 3)], TARGET);
    expect([...new Set(list.map((s) => s.food))]).toEqual(["b", "s", "d"]);
  });

  it("by nutrient: sorted, and foods stay together inside a nutrient", () => {
    const list = daySlices([entry("a", "lunch", rice, 1), entry("b", "dinner", rice, 2)], TARGET, "nutrient");
    const kinds = list.map((s) => s.kind);
    expect(kinds).toEqual([...kinds].sort((x, y) => x - y));
    const carbs = list.filter((s) => KINDS[s.kind] === "carbs").map((s) => s.food);
    expect(carbs).toEqual([...carbs].sort());
  });

  it("the small figures of the week show the same slices", () => {
    const day = [entry("a", "lunch", rice, 1), entry("b", "dinner", oil, 2)];
    expect(kindsOfDay(day, TARGET)).toEqual(daySlices(day, TARGET).map((s) => s.kind));
  });
});
