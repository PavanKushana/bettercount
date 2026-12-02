/**
 * ideas.test.ts - food ideas, quick entries, saved meals and the weekly check-in.
 */
import { describe, expect, it } from "vitest";
import { buildCatalog, BUILTIN_FOODS } from "./catalog";
import { checkin, worthChanging, type DayIntake } from "./checkin";
import { addDays } from "./dates";
import { NO_FILTER } from "./diet";
import { foodIdeas, ideaPairs, isIdeaFood, type Left } from "./ideas";
import { quickNutrients } from "./quick";
import { sumNutrients } from "./nutrition";
import { computeTargets } from "./targets";
import { NO_OVERRIDES, type WeightEntry } from "./types";

const { foods } = buildCatalog([], []);
const left: Left = { kcal: 600, protein: 40, fiber: 15 };

describe("food ideas", () => {
  it("every idea fits into the calories that are left and gives protein or fibre", () => {
    for (const l of [left, { kcal: 200, protein: 10, fiber: 5 }, { kcal: 1800, protein: 120, fiber: 30 }]) {
      const ideas = foodIdeas(foods, l, NO_FILTER, []);
      expect(ideas.length).toBeGreaterThan(2);
      for (const i of ideas) {
        expect(i.nutrients.kcal, i.food.name).toBeLessThanOrEqual(l.kcal);
        expect(i.nutrients.protein + (i.nutrients.fiber ?? 0), i.food.name).toBeGreaterThan(1);
      }
    }
  });

  it("never suggests raw meat, dry lentils, flour, oil, sweets or drinks", () => {
    const bad = foods.filter((f) => /, raw$|, dry$|flour|oil$|sugar|cola|beer|chips/i.test(f.name) && f.name !== "Oats, rolled, dry");
    expect(bad.length).toBeGreaterThan(20);
    for (const f of bad.filter((x) => !["vegetables", "nuts"].includes(x.category))) expect(isIdeaFood(f), f.name).toBe(false);
    expect(isIdeaFood(foods.find((f) => f.name === "Lentils, cooked")!)).toBe(true);
    expect(isIdeaFood(foods.find((f) => f.name === "Egg, raw")!)).toBe(false);
  });

  it("follows the diet filter and the foods people do not eat", () => {
    const vegan = foodIdeas(foods, left, { show: "vegan", noEggs: false }, []);
    expect(vegan.length).toBeGreaterThan(2);
    expect(vegan.every((i) => i.food.diet === "vegan")).toBe(true);
    const without = foodIdeas(foods, left, NO_FILTER, ["beans", vegan[0].food.id]);
    expect(without.some((i) => i.food.category === "beans" || i.food.id === vegan[0].food.id)).toBe(false);
  });

  it("is varied: at most two of a category", () => {
    const perCat = new Map<string, number>();
    for (const i of foodIdeas(foods, left, NO_FILTER, [])) perCat.set(i.food.category, (perCat.get(i.food.category) ?? 0) + 1);
    expect(Math.max(...perCat.values())).toBeLessThanOrEqual(2);
  });

  it("says nothing when there is no room, or when both goals are reached", () => {
    expect(foodIdeas(foods, { kcal: 40, protein: 40, fiber: 10 }, NO_FILTER, [])).toEqual([]);
    expect(foodIdeas(foods, { kcal: 800, protein: 0, fiber: 0 }, NO_FILTER, [])).toEqual([]);
  });

  it("a pair stays inside the calories together", () => {
    const pairs = ideaPairs(foods, left, NO_FILTER, []);
    expect(pairs.length).toBeGreaterThan(1);
    for (const [a, b] of pairs) {
      expect(a.food.category).not.toBe(b.food.category);
      expect(a.nutrients.kcal + b.nutrients.kcal).toBeLessThanOrEqual(left.kcal);
    }
    // the first pair really closes the gap: 40 g protein and 15 g fibre are missing
    const sum = (pick: (i: (typeof pairs)[0][0]) => number) => pairs[0].reduce((s, i) => s + pick(i), 0);
    expect(sum((i) => i.nutrients.protein)).toBeGreaterThan(32);
    expect(sum((i) => i.nutrients.fiber ?? 0)).toBeGreaterThan(10);
    // early in the day too: a pair is a good meal, with protein and fibre
    const morning = ideaPairs(foods, { kcal: 1850, protein: 122, fiber: 30 }, NO_FILTER, [])[0];
    expect(morning[0].nutrients.protein + morning[1].nutrients.protein).toBeGreaterThan(28);
    // and no food comes twice
    const ids = pairs.flat().map((i) => i.food.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("the raw mark is on raw and dry food only", () => {
    const raw = BUILTIN_FOODS.filter((f) => f.raw).map((f) => f.name);
    expect(raw).toContain("Chicken breast, raw");
    expect(raw).toContain("Toor dal (pigeon peas), dry");
    expect(raw).not.toContain("Oats, rolled, dry");
    expect(raw).not.toContain("Rice, white, cooked");
    expect(raw).not.toContain("Peanuts, raw");
  });
});

describe("the food list", () => {
  it("212 foods, every one with 1 to 4 sizes", () => {
    expect(BUILTIN_FOODS).toHaveLength(212);
    for (const f of BUILTIN_FOODS) {
      expect(f.portions.length, f.name).toBeGreaterThan(0);
      expect(f.portions.length, f.name).toBeLessThanOrEqual(4);
      expect(f.portions.some(([l]) => /\boz\b|\bquart\b|package|\blb\b/.test(l)), f.name).toBe(false);
    }
  });

  it("no home dishes in the lists, but old days and favourites still find them", () => {
    const c = buildCatalog([], []);
    expect(c.recipes).toEqual([]);
    expect(c.recipesById.get("r-pappu")!.name).toContain("Pappu");
  });

  it("cream is measured as fluid cream, not whipped", () => {
    expect(BUILTIN_FOODS.find((f) => f.name.startsWith("Whipping cream"))!.gramsPerMl).toBeCloseTo(1.006, 3);
  });
});

describe("quick entry", () => {
  it("only calories known: fibre is not known, and the sum says at least", () => {
    const n = quickNutrients(700, null);
    expect(n.kcal).toBe(700);
    expect(n.fiber).toBeNull();
    expect(sumNutrients([n]).fiberPartial).toBe(true);
    expect(quickNutrients(700, 30).protein).toBe(30);
  });
});

describe("weekly check-in", () => {
  const today = "2026-12-01";
  const days = (n: number, kcal: number): DayIntake[] => Array.from({ length: n }, (_, i) => ({ date: addDays(today, -1 - i), kcal }));
  /** Weigh-ins every second day, going down by `perWeek` kg a week. */
  const weights = (perWeek: number): WeightEntry[] =>
    Array.from({ length: 14 }, (_, i) => ({ date: addDays(today, -i * 2), kg: 78 - ((i * 2) / 7) * perWeek, updatedAt: 1 }));

  it("2,000 kcal a day and 0.4 kg a week down = 2,000 + 440 = 2,440", () => {
    const r = checkin(days(27, 2000), weights(-0.4), today, 2405);
    expect(r).toMatchObject({ kind: "result", burn: 2440, change: 30 });
    expect(worthChanging(r)).toBe(false); // 30 kcal is noise
  });

  it("weight stays the same on 2,700 kcal: that is the burn", () => {
    const r = checkin(days(27, 2700), weights(0), today, 2405);
    expect(r).toMatchObject({ kind: "result", burn: 2700, change: 290 });
    expect(worthChanging(r)).toBe(true);
  });

  it("waits for 14 logged days and enough weigh-ins", () => {
    expect(checkin(days(13, 2000), weights(-0.4), today, 2405).kind).toBe("waiting");
    expect(checkin(days(27, 2000), weights(-0.4).slice(0, 2), today, 2405).kind).toBe("waiting");
  });

  it("half the days missing in between: waits", () => {
    expect(checkin(days(28, 2000).filter((_, i) => i % 2 === 0), weights(-0.4), today, 2405).kind).toBe("waiting");
  });

  it("days that look half empty do not count, today does not count", () => {
    expect(checkin([...days(27, 300)], weights(-0.4), today, 2405).kind).toBe("waiting");
    const withToday = checkin([...days(27, 2000), { date: today, kcal: 9000 }], weights(-0.4), today, 2405);
    expect(withToday).toMatchObject({ burn: 2440 });
  });

  it("a result far from the formula is called a log with gaps, never a new target", () => {
    const r = checkin(days(27, 1000), weights(-0.1), today, 2405);
    expect(r.kind).toBe("gaps");
    expect(worthChanging(r)).toBe(false);
  });

  it("the measured burn moves the target, and the safe floor still holds", () => {
    const base = { sex: "male" as const, age: 26, heightCm: 175, weightKg: 78, activity: "light" as const, goal: "lose" as const, rateKgPerWeek: 0.5, overrides: NO_OVERRIDES };
    expect(computeTargets({ ...base, measuredBurn: 2700 }).kcal).toBe(2150);
    expect(computeTargets({ ...base, measuredBurn: 1800 }).kcal).toBe(1500);
  });
});
