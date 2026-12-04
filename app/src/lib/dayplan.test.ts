/**
 * dayplan.test.ts - "Plan my day": a whole day of real meals that lands near all five targets, follows the wishes,
 * and says honestly when the chosen foods can not get there.
 */
import { describe, expect, it } from "vitest";
import { amountInBase } from "./amount";
import { buildCatalog } from "./catalog";
import { matchesDiet, NO_FILTER, type DietFilter } from "./diet";
import { foodKind, mealPattern, partAmounts, planDay, type DayPlan, type PlanWishes } from "./dayplan";
import { computeTargets } from "./targets";
import { NO_OVERRIDES, type Food } from "./types";

const { foods } = buildCatalog([], []);
const byName = (name: string) => foods.find((f) => f.name === name)!;
const ids = (...names: string[]) => names.map((n) => byName(n).id);
const VEGAN: DietFilter = { show: "vegan", noEggs: false };
const VEG: DietFilter = { show: "vegetarian", noEggs: false };
const SLOW = { timeout: 30_000 }; // every plan is a few thousand small tries

/** The targets of a typical adult. */
function targets(sex: "male" | "female", weightKg: number, goal: "lose" | "maintain") {
  return computeTargets({ sex, age: 30, heightCm: sex === "male" ? 178 : 165, weightKg, activity: "light", goal, rateKgPerWeek: goal === "lose" ? 0.5 : 0, overrides: NO_OVERRIDES });
}
const keep = targets("male", 78, "maintain");
const lose = targets("female", 60, "lose");

const wishes = (more: Partial<PlanWishes> = {}): PlanWishes => ({ meals: 3, diet: NO_FILTER, dislikes: [], likes: [], drink: "none", ...more });
/** The foods of the meals, without the morning drink. */
const mealFoods = (plan: DayPlan): Food[] => plan.meals.flatMap((m) => m.items.filter((i) => !i.drink).map((i) => i.food));

describe("a whole day of real meals", () => {
  it("lands near every target for different people, diets and numbers of meals", SLOW, () => {
    let good = 0;
    let all = 0;
    for (const t of [keep, lose]) {
      for (const diet of [NO_FILTER, VEG, VEGAN]) {
        for (const meals of [2, 3, 4, 5]) {
          const plan = planDay(foods, t, wishes({ meals, diet, drink: "coffee", drinkMilk: true }), 1)!;
          all++;
          if (plan.misses.length === 0) good++;
          expect(Math.abs(plan.totals.kcal - t.kcal) / t.kcal, `${meals} meals`).toBeLessThan(0.15); // never far off
        }
      }
    }
    expect(good / all).toBeGreaterThanOrEqual(0.85);
  });

  it("has the meals that were asked for, each with a meal type", SLOW, () => {
    const two = planDay(foods, keep, wishes({ meals: 2 }))!;
    expect(two.meals.map((m) => [m.label, m.meal])).toEqual([["Lunch", "lunch"], ["Dinner", "dinner"]]);
    const five = planDay(foods, keep, wishes({ meals: 5 }))!;
    expect(five.meals.map((m) => m.label)).toEqual(["Breakfast", "Snack 1", "Lunch", "Snack 2", "Dinner"]);
    for (const m of five.meals) expect(m.type).not.toBe("From your foods");
    expect(mealPattern(4).reduce((s, m) => s + m.share, 0)).toBeCloseTo(1);
  });

  it("never puts two foods of the same kind in one meal (no two yogurts), only a second vegetable or fruit", SLOW, () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      for (const meals of [3, 4]) {
        for (const m of planDay(foods, lose, wishes({ meals }), seed)!.meals) {
          const kinds = m.items.filter((i) => !i.drink).map((i) => foodKind(i.food));
          for (const kind of new Set(kinds)) {
            if (kind === "veg" || kind === "fruit") continue;
            expect(kinds.filter((k) => k === kind).length, `${m.label}: ${m.items.map((i) => i.food.name).join(", ")}`).toBe(1);
          }
        }
      }
    }
  });

  it("keeps meat, rice and pasta out of breakfast, oats out of dinner, and seeds and nuts small", SLOW, () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const plan = planDay(foods, keep, wishes({ meals: 4 }), seed)!;
      for (const m of plan.meals) {
        for (const i of m.items) {
          const kind = foodKind(i.food);
          if (m.meal === "breakfast") expect(["protein", "starch", "legume"], i.food.name).not.toContain(kind);
          if (m.meal === "dinner" || m.meal === "lunch") expect(kind, i.food.name).not.toBe("cereal");
          if (kind === "seeds") expect(amountInBase(i.food, i.amount), i.food.name).toBeLessThanOrEqual(25);
          if (kind === "nuts") expect(amountInBase(i.food, i.amount), i.food.name).toBeLessThanOrEqual(40);
        }
      }
    }
  });

  it("follows the wishes: which breakfasts, a warm lunch with a cold dinner, and the morning drink", SLOW, () => {
    const porridge = planDay(foods, keep, wishes({ breakfasts: ["porridge"] }), 2)!;
    expect(porridge.meals[0].type).toBe("Porridge");
    for (const seed of [1, 2, 3]) {
      const plan = planDay(foods, keep, wishes({ warm: "lunch" }), seed)!;
      expect(["Warm plate", "Dal with rice or roti", "Ready meal and salad"]).toContain(plan.meals[1].type);
      expect(["Bread dinner", "Salad bowl"]).toContain(plan.meals[2].type);
    }
    const coffee = planDay(foods, keep, wishes({ drink: "coffee", drinkMilk: true }))!;
    expect(coffee.meals[0].items.filter((i) => i.drink).map((i) => [i.food.name, i.amount.quantity])).toEqual([["Coffee, black", 1], ["Milk, low fat (1%)", 100]]);
    const tea = planDay(foods, keep, wishes({ drink: "tea", drinkMilk: true, diet: VEGAN }))!;
    expect(tea.meals[0].items.filter((i) => i.drink).map((i) => i.food.name)).toEqual(["Black tea, no milk", "Soy milk, original"]);
    expect(planDay(foods, keep, wishes({ drink: "none" }))!.meals[0].items.some((i) => i.drink)).toBe(false);
  });

  it("follows the diet filter and never suggests what is marked as never", SLOW, () => {
    for (const diet of [VEGAN, VEG]) {
      for (const f of mealFoods(planDay(foods, lose, wishes({ diet }))!)) expect(matchesDiet(f.diet, diet), f.name).toBe(true);
    }
    const hidden = mealFoods(planDay(foods, lose, wishes(), 4)!)[0];
    const again = planDay(foods, lose, wishes({ dislikes: [hidden.id, "meat"] }), 4)!;
    expect(mealFoods(again).some((f) => f.id === hidden.id || f.category === "meat")).toBe(false);
  });

  it("takes whole groups and single foods as 'foods I like'", SLOW, () => {
    const likes = [...ids("Chicken breast, roasted", "Rice, white, cooked", "Curd / yogurt, whole milk", "Oats, rolled, dry", "Bread, whole wheat", "Chia seeds"), "fruits", "vegetables"];
    const plan = planDay(foods, lose, wishes({ likes }))!;
    for (const f of mealFoods(plan)) expect(likes.includes(f.id) || likes.includes(f.category), f.name).toBe(true);
    expect(mealFoods(plan).some((f) => f.category === "vegetables")).toBe(true);
    expect(plan.notes).toEqual([]);
  });

  it("says so when your foods miss a part of a meal, and when they can not reach a target", SLOW, () => {
    const few = planDay(foods, lose, wishes({ likes: ids("Chicken breast, roasted", "Rice, white, cooked", "Curd / yogurt, whole milk", "Oats, rolled, dry", "Chia seeds") }))!;
    expect(few.notes.join(" ")).toMatch(/without fruit, because it is not in your foods/); // says exactly which part is missing
    expect(few.meals[0].type).not.toBe("From your foods"); // overnight oats or a yogurt bowl, just without fruit
    const fruit = foods.filter((f) => f.category === "fruits" && !f.raw).map((f) => f.id);
    const onlyFruit = planDay(foods, keep, wishes({ likes: fruit }))!;
    expect(onlyFruit.notes.join(" ")).toMatch(/no full breakfast/);
    const protein = onlyFruit.misses.find((m) => m.key === "protein")!;
    expect(protein.got).toBeLessThan(protein.want * 0.9);
    for (const f of onlyFruit.helpers) expect((f.per100g.protein * 4) / f.per100g.kcal, f.name).toBeGreaterThan(0.25); // real protein foods
  });

  it("puts dal with roti or rice, and curd beside it", SLOW, () => {
    const likes = [...ids("Lentils, cooked", "Roti / chapati, whole wheat", "Curd / yogurt, whole milk", "Cottage cheese (2%)"), "vegetables"];
    for (const seed of [1, 2, 3]) {
      const lunch = planDay(foods, keep, wishes({ likes, meals: 2 }), seed)!.meals[0];
      expect(lunch.type).toBe("Dal with rice or roti");
      const names = lunch.items.map((i) => i.food.name);
      expect(names).toContain("Roti / chapati, whole wheat");
      expect(names).not.toContain("Cottage cheese (2%)");
    }
  });

  it("gives the same plan for the same seed, and another one for a new seed", SLOW, () => {
    const names = (seed: number) => mealFoods(planDay(foods, keep, wishes(), seed)!).map((f) => f.name).join();
    expect(names(3)).toBe(names(3));
    expect(new Set([1, 2, 3, 4].map(names)).size).toBeGreaterThan(1);
  });

  it("plans only the empty meals, and one more snack when every meal has food but there is room", SLOW, () => {
    const rest = { kcal: 900, protein: 40, fat: 30, fiber: 12, carbs: 110 };
    expect(planDay(foods, rest, wishes(), 1, ["breakfast"])!.meals.map((m) => m.label)).toEqual(["Lunch", "Dinner"]);
    expect(planDay(foods, { ...rest, kcal: 500 }, wishes(), 1, ["breakfast", "lunch", "dinner"])!.meals.map((m) => m.label)).toEqual(["Snack"]);
  });

  it("does not plan when the day is already full", () => {
    expect(planDay(foods, { kcal: 100, protein: 5, fat: 3, fiber: 2, carbs: 10 }, wishes())).toBeNull();
  });
});

describe("meals a person would eat", () => {
  it("no dairy side with every warm plate, at most 3 eggs a meal, never the same vegetable twice in one meal", SLOW, () => {
    const high = { kcal: 1360, protein: 119, fiber: 30, fat: 45, carbs: 105 }; // a lot of protein for few calories
    for (const likes of [["fruits", "vegetables", "dairy", "eggs", "frozen"], []]) {
      for (const seed of [1, 2, 3, 4]) {
        const plan = planDay(foods, high, wishes({ likes }), seed)!;
        let eggs = 0;
        for (const m of plan.meals) {
          const items = m.items.filter((i) => !i.drink);
          if (m.type === "Warm plate") expect(items.some((i) => ["yogurt", "cheese"].includes(foodKind(i.food)!)), m.items.map((i) => i.food.name).join()).toBe(false);
          const bases = items.map((i) => i.food.name.toLowerCase().split(/[ ,(]/)[0].replace(/s$/, "").replace(/oe$/, "o"));
          expect(new Set(bases).size, bases.join()).toBe(bases.length);
          for (const i of items) if (foodKind(i.food) === "egg") {
            expect(amountInBase(i.food, i.amount)).toBeLessThanOrEqual(160);
            eggs += amountInBase(i.food, i.amount);
          }
          if (m.meal === "breakfast") for (const i of items) expect(i.food.name, "breakfast side").not.toMatch(/broccoli|cauliflower|cabbage|lettuce/i);
        }
        expect(eggs).toBeLessThanOrEqual(260); // about 4 to 5 eggs a day at most, even when protein is short
      }
    }
  });

  it("is honest when the foods you like can not reach the protein, and names foods that would help", SLOW, () => {
    const high = { kcal: 1360, protein: 119, fiber: 30, fat: 45, carbs: 105 };
    const plan = planDay(foods, high, wishes({ likes: ["fruits", "vegetables", "dairy", "eggs"] }), 1)!;
    if (plan.misses.some((m) => m.key === "protein")) expect(plan.helpers.length).toBeGreaterThan(0);
    expect(plan.notes.join(" ")).toMatch(/oats or muesli|bread/); // the breakfast part that is missing, by name
  });
});

describe("what a food is in a meal, and how much of it", () => {
  it("knows the kind of a food, and leaves out seasoning, cream, drinks and raw food", () => {
    const kinds: [string, string | null][] = [
      ["Curd / yogurt, whole milk", "yogurt"], ["Milk, whole", "milk"], ["Soy milk, original", "milk"], ["Roti / chapati, whole wheat", "bread"],
      ["Oats, rolled, dry", "cereal"], ["Chia seeds", "seeds"], ["Peanut butter", "spread"], ["Hummus", "spread"], ["Ham, sliced", "coldcut"],
      ["Chicken breast, roasted", "protein"], ["Lentils, cooked", "legume"], ["Potato, boiled", "starch"], ["Sweet corn, canned", "veg"],
      ["Avocado", "avocado"], ["Pizza, cheese", "ready"], ["Fish sticks", "protein"],
      ["Onion", null], ["Whipping cream (36% fat)", null], ["Coffee, black", null], ["Chicken breast, raw", null], ["Whey protein powder", null],
    ];
    for (const [name, kind] of kinds) expect(foodKind(byName(name)), name).toBe(kind);
  });

  it("uses normal amounts: eggs and roti one by one, a handful of nuts at most, small pieces in grams", () => {
    expect(partAmounts(byName("Egg, boiled"), "egg").map((a) => a.quantity)).toEqual([1, 2, 3]);
    expect(partAmounts(byName("Roti / chapati, whole wheat"), "bread").map((a) => a.quantity)).toEqual([1, 2, 3]);
    for (const a of partAmounts(byName("Almonds"), "nuts")) expect(amountInBase(byName("Almonds"), a)).toBeLessThanOrEqual(40);
    expect(partAmounts(byName("Mushrooms"), "veg").every((a) => a.unit === "g")).toBe(true);
    expect(partAmounts(byName("Rice, white, cooked"), "starch").map((a) => a.quantity)).toEqual([1, 1.5, 2]);
  });
});
