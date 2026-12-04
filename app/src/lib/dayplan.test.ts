/**
 * dayplan.test.ts - "Plan my day": a whole day of food that lands near all five targets, follows the wishes,
 * and says honestly when the chosen foods can not get there.
 */
import { describe, expect, it } from "vitest";
import { buildCatalog } from "./catalog";
import { matchesDiet, NO_FILTER, type DietFilter } from "./diet";
import { amountInBase } from "./amount";
import { amountsFor, fitsMeal, mealPattern, planDay, type PlanWishes } from "./dayplan";
import { computeTargets } from "./targets";
import { NO_OVERRIDES, type Food } from "./types";

const { foods } = buildCatalog([], []);
const byName = (name: string) => foods.find((f) => f.name === name)!;
const VEGAN: DietFilter = { show: "vegan", noEggs: false };
const VEG: DietFilter = { show: "vegetarian", noEggs: false };

/** The targets of a typical adult. */
function targets(sex: "male" | "female", weightKg: number, goal: "lose" | "maintain") {
  return computeTargets({ sex, age: 30, heightCm: sex === "male" ? 178 : 165, weightKg, activity: "light", goal, rateKgPerWeek: goal === "lose" ? 0.5 : 0, overrides: NO_OVERRIDES });
}

const wishes = (more: Partial<PlanWishes> = {}): PlanWishes => ({ meals: 3, diet: NO_FILTER, dislikes: [], likes: [], ...more });
const allFoods = (plan: NonNullable<ReturnType<typeof planDay>>): Food[] => plan.meals.flatMap((m) => m.items.map((i) => i.food));

describe("a whole day of food", () => {
  it("lands near every target for different people, diets and numbers of meals", () => {
    let good = 0;
    let all = 0;
    for (const t of [targets("male", 78, "maintain"), targets("female", 60, "lose")]) {
      for (const diet of [NO_FILTER, VEG, VEGAN]) {
        for (const meals of [2, 3, 4, 5]) {
          const plan = planDay(foods, t, wishes({ meals, diet }), 1)!;
          all++;
          if (plan.misses.length === 0) good++;
          expect(Math.abs(plan.totals.kcal - t.kcal) / t.kcal, `${meals} meals`).toBeLessThan(0.15); // never far off
        }
      }
    }
    expect(good / all).toBeGreaterThanOrEqual(0.9);
  });

  it("has the meals that were asked for, in the right places of the log", () => {
    const t = targets("male", 78, "maintain");
    expect(planDay(foods, t, wishes({ meals: 2 }))!.meals.map((m) => [m.label, m.meal])).toEqual([["Lunch", "lunch"], ["Dinner", "dinner"]]);
    expect(planDay(foods, t, wishes({ meals: 5 }))!.meals.map((m) => m.label)).toEqual(["Breakfast", "Snack 1", "Lunch", "Snack 2", "Dinner"]);
    expect(mealPattern(4).reduce((s, m) => s + m.share, 0)).toBeCloseTo(1);
  });

  it("follows the diet filter and never suggests what is marked as never", () => {
    const t = targets("female", 60, "lose");
    for (const diet of [VEGAN, VEG]) {
      for (const f of allFoods(planDay(foods, t, wishes({ diet }))!)) expect(matchesDiet(f.diet, diet), f.name).toBe(true);
    }
    const plain = planDay(foods, t, wishes(), 4)!;
    const hidden = allFoods(plain)[0];
    const again = planDay(foods, t, wishes({ dislikes: [hidden.id, "meat"] }), 4)!;
    expect(allFoods(again).some((f) => f.id === hidden.id || f.category === "meat")).toBe(false);
  });

  it("uses only the foods you like, and says honestly when they can not reach a target", () => {
    const t = targets("male", 78, "maintain");
    const fruit = foods.filter((f) => f.category === "fruits" && !f.raw).map((f) => f.id);
    const plan = planDay(foods, t, wishes({ likes: fruit }))!;
    expect(allFoods(plan).every((f) => fruit.includes(f.id))).toBe(true);
    const protein = plan.misses.find((m) => m.key === "protein")!;
    expect(protein.got).toBeLessThan(protein.want * 0.9);
    expect(plan.helpers.length).toBeGreaterThan(0);
    for (const f of plan.helpers) expect((f.per100g.protein * 4) / f.per100g.kcal, f.name).toBeGreaterThan(0.25); // real protein foods
  });

  it("gives the same plan for the same seed, and another one for a new seed", () => {
    const t = targets("male", 78, "maintain");
    const names = (seed: number) => allFoods(planDay(foods, t, wishes(), seed)!).map((f) => f.name).join();
    expect(names(3)).toBe(names(3));
    expect(new Set([1, 2, 3, 4].map(names)).size).toBeGreaterThan(1);
  });

  it("plans only the empty meals, and one more snack when every meal has food but there is room", () => {
    const t = targets("male", 78, "maintain");
    const rest = { kcal: 900, protein: 40, fat: 30, fiber: 12, carbs: 110 };
    expect(planDay(foods, rest, wishes(), 1, ["breakfast"])!.meals.map((m) => m.label)).toEqual(["Lunch", "Dinner"]);
    expect(planDay(foods, { ...rest, kcal: 500 }, wishes(), 1, ["breakfast", "lunch", "dinner"])!.meals.map((m) => m.label)).toEqual(["Snack"]);
    expect(planDay(foods, t, wishes(), 1, ["breakfast"])!.meals).toHaveLength(2);
  });

  it("does not plan when the day is already full", () => {
    expect(planDay(foods, { kcal: 100, protein: 5, fat: 3, fiber: 2, carbs: 10 }, wishes())).toBeNull();
  });
});

describe("meals and portions that make sense", () => {
  it("keeps meat and rice out of breakfast, and milk out of dinner", () => {
    expect(fitsMeal(byName("Chicken breast, roasted"), "breakfast")).toBe(false);
    expect(fitsMeal(byName("Rice, white, cooked"), "breakfast")).toBe(false);
    expect(fitsMeal(byName("Oats, rolled, dry"), "breakfast")).toBe(true);
    expect(fitsMeal(byName("Milk, whole"), "dinner")).toBe(false);
    expect(fitsMeal(byName("Lentils, cooked"), "dinner")).toBe(true);
  });

  it("uses normal amounts: a handful of nuts at most, pieces one by one, bowls in halves", () => {
    for (const a of amountsFor(byName("Almonds"))) expect(amountInBase(byName("Almonds"), a)).toBeLessThanOrEqual(40);
    expect(amountsFor(byName("Egg, boiled")).map((a) => a.quantity)).toEqual([1, 2, 3]);
    expect(amountsFor(byName("Rice, white, cooked")).map((a) => a.quantity)).toEqual([0.5, 1, 1.5, 2]);
  });

  it("never plans cream, seasoning or protein powder as a dish, unless you picked them", () => {
    const t = targets("male", 78, "maintain");
    for (const seed of [1, 2, 3]) {
      for (const f of allFoods(planDay(foods, t, wishes(), seed)!)) expect(f.name, f.name).not.toMatch(/cream(?! cheese)|whey|onion|garlic|chilli/i);
    }
  });
});
