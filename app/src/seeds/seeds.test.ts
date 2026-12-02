/**
 * seeds.test.ts - checks the picture maths: the golden angle, splitting seeds, where the calories come from,
 * and the seeds of a day.
 * Run with: npm test
 */
import { describe, expect, it } from "vitest";
import { BUILTIN_FOODS } from "../lib/catalog";
import { quickNutrients } from "../lib/quick";
import type { LogEntry, Meal, Nutrients } from "../lib/types";
import { GOLDEN_ANGLE, seedAngle, seedRadius, shortTurn, spacingFor, splitSeeds } from "./golden";
import { arrange, daySeeds, energyMix, mealGap, SEED_KINDS, seedCounts } from "./mix";

const food = (name: string) => BUILTIN_FOODS.find((f) => f.name === name)!.per100g;

/** A log entry with these nutrients. */
function entry(id: string, meal: Meal, nutrients: Nutrients, createdAt = 1): LogEntry {
  return { id, date: "2026-12-01", meal, kind: "food", refId: "x", name: id, amountLabel: "", nutrients, createdAt, updatedAt: 1 };
}

describe("the golden angle", () => {
  it("is the well-known 137.5 degrees", () => {
    expect((GOLDEN_ANGLE * 180) / Math.PI).toBeCloseTo(137.508, 3);
  });

  it("gives every seed the same area, and the last one ends at the edge", () => {
    const spacing = spacingFor(200, 150);
    expect(seedRadius(200, spacing)).toBeCloseTo(150);
    const area = (i: number) => seedRadius(i + 1, spacing) ** 2 - seedRadius(i, spacing) ** 2;
    expect(area(10)).toBeCloseTo(area(150));
  });

  it("no two seeds touch: the closest pair keeps its distance at any count", () => {
    for (const count of [50, 200, 350]) {
      const pts = Array.from({ length: count }, (_, i) => {
        const r = seedRadius(i, 1);
        return [r * Math.cos(seedAngle(i)), r * Math.sin(seedAngle(i))];
      });
      let closest = Infinity;
      for (let i = 0; i < count; i++) for (let j = 0; j < i; j++) closest = Math.min(closest, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]));
      expect(closest).toBeGreaterThan(1.4); // in units of the spacing
    }
  });

  it("turns the short way round", () => {
    expect(shortTurn(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2);
    expect(shortTurn(Math.PI * 2 - 0.1, 0.1)).toBeCloseTo(0.2);
    expect(Math.abs(shortTurn(0, 40))).toBeLessThanOrEqual(Math.PI);
  });
});

describe("splitting seeds", () => {
  it("always adds up to the count", () => {
    for (const count of [1, 7, 21, 200]) {
      expect(splitSeeds([1, 1, 1], count).reduce((a, b) => a + b)).toBe(count);
      expect(splitSeeds([0.3, 12, 88.1, 4], count).reduce((a, b) => a + b)).toBe(count);
    }
  });

  it("gives nothing to empty parts, and copes with nothing at all", () => {
    expect(splitSeeds([0, 5, 0], 9)).toEqual([0, 9, 0]);
    expect(splitSeeds([0, 0], 9)).toEqual([0, 0]);
    expect(splitSeeds([], 9)).toEqual([]);
  });
});

describe("where the calories come from", () => {
  it("adds up to the food's own calories for every built-in food", () => {
    for (const f of BUILTIN_FOODS) {
      const mix = energyMix(f.per100g);
      const sum = SEED_KINDS.reduce((s, k) => s + mix[k], 0);
      expect(sum, f.name).toBeCloseTo(f.per100g.kcal, 6);
      for (const k of SEED_KINDS) expect(mix[k], `${f.name} ${k}`).toBeGreaterThanOrEqual(0);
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

  it("unknown fibre counts as no seeds, not as an error", () => {
    expect(seedCounts({ ...food("Lentils, cooked"), fiber: null }, 21).reduce((a, b) => a + b)).toBe(21);
  });
});

describe("the seeds of a day", () => {
  const rice = { ...food("Rice, white, cooked"), kcal: 195 };
  const oil = { ...food("Olive oil"), kcal: 44 };

  it("has one seed per 10 kcal of the whole day, also with small foods", () => {
    const entries = Array.from({ length: 9 }, (_, i) => entry(`o${i}`, "lunch", { ...oil, kcal: 4 }, i));
    expect(daySeeds(entries)).toHaveLength(4); // 9 x 4 = 36 kcal
    expect(daySeeds([entry("a", "lunch", rice), entry("b", "dinner", oil, 2)])).toHaveLength(24); // 239 kcal
    expect(daySeeds([])).toEqual([]);
  });

  it("keeps its keys when another food is added, so the seeds can travel", () => {
    const one = daySeeds([entry("a", "lunch", rice, 1)]);
    const two = daySeeds([entry("a", "lunch", rice, 1), entry("b", "dinner", oil, 2)]);
    expect(two.slice(0, one.length).map((s) => s.key)).toEqual(one.map((s) => s.key));
    expect(new Set(two.map((s) => s.key)).size).toBe(two.length);
  });

  it("is arranged in rings by nutrient, without gaps", () => {
    const placed = arrange(daySeeds([entry("a", "lunch", rice, 1), entry("b", "dinner", oil, 2)]), "nutrient");
    expect(placed.map((s) => s.place)).toEqual(placed.map((_, i) => i));
    const ranks = placed.map((s) => SEED_KINDS.indexOf(s.kind));
    expect(ranks).toEqual([...ranks].sort((x, y) => x - y));
  });

  it("is arranged in rings by meal, breakfast in the middle, with a gap between meals", () => {
    const seeds = daySeeds([entry("d", "dinner", oil, 1), entry("b", "breakfast", rice, 2)]);
    const placed = arrange(seeds, "meal");
    expect(placed[0]).toMatchObject({ meal: "breakfast", place: 0 });
    const breakfast = placed.filter((s) => s.meal === "breakfast").length;
    const firstDinner = placed.find((s) => s.meal === "dinner")!;
    expect(firstDinner.place).toBe(breakfast + mealGap(breakfast));
    expect(mealGap(200)).toBeGreaterThan(mealGap(20)); // the ring is longer further out
    expect(placed).toHaveLength(seeds.length);
  });
});
