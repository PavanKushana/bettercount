/**
 * dayplan.ts - "Plan my day": a whole day of food that fits the targets (calories, protein, fibre, fat, carbs).
 *
 * This is the "diet problem": pick foods and amounts so that several sums land near their targets at once.
 * No AI and no library: a small search that runs on the phone in a few milliseconds.
 *   1. Only foods you can eat as they are (like the food ideas), that pass the diet filter, that you did not mark
 *      as "never", and, if you ticked foods you like, only those.
 *   2. Every meal gets a few foods that fit it (no chicken for breakfast), in normal portions (1 bowl, 2 slices).
 *   3. Then many small changes (one portion more or less, another food, one food more or less), and a change is
 *      kept when the day gets closer to the targets. A seed makes it repeatable, and "New suggestion" = a new seed.
 * Close enough = calories, fat and carbs within 10%, protein and fibre at least 90% (more of those two is fine).
 * When the chosen foods can not get there, the plan says so and names foods that would help.
 */
import { amountNutrients, portionStep, type Amount } from "./amount";
import { matchesDiet, type DietFilter } from "./diet";
import { isIdeaFood } from "./ideas";
import type { MacroSet } from "./targets";
import type { Food, Meal, Nutrients } from "./types";

export type MacroKey = keyof MacroSet;

export interface PlanItem {
  food: Food;
  amount: Amount;
  nutrients: Nutrients;
}

export interface PlanMeal {
  meal: Meal; // where it goes in the log
  label: string; // "Breakfast", "Snack 1" ...
  items: PlanItem[];
}

/** A target the plan does not reach. */
export interface Miss {
  key: MacroKey;
  got: number;
  want: number;
}

export interface DayPlan {
  meals: PlanMeal[];
  totals: MacroSet;
  misses: Miss[];
  helpers: Food[]; // foods that would close the biggest gap (when there is one)
}

export interface PlanWishes {
  meals: number; // meals per day, 2 to 5
  diet: DietFilter;
  dislikes: string[]; // food ids and whole groups that are never suggested
  likes: string[]; // food ids; empty = any food
}

/** The meals of a day for each number of meals, with their share of the calories. */
const PATTERNS: Record<number, { meal: Meal; label: string; share: number }[]> = {
  2: [
    { meal: "lunch", label: "Lunch", share: 0.45 },
    { meal: "dinner", label: "Dinner", share: 0.55 },
  ],
  3: [
    { meal: "breakfast", label: "Breakfast", share: 0.28 },
    { meal: "lunch", label: "Lunch", share: 0.38 },
    { meal: "dinner", label: "Dinner", share: 0.34 },
  ],
  4: [
    { meal: "breakfast", label: "Breakfast", share: 0.25 },
    { meal: "lunch", label: "Lunch", share: 0.33 },
    { meal: "snack", label: "Snack", share: 0.12 },
    { meal: "dinner", label: "Dinner", share: 0.3 },
  ],
  5: [
    { meal: "breakfast", label: "Breakfast", share: 0.22 },
    { meal: "snack", label: "Snack 1", share: 0.1 },
    { meal: "lunch", label: "Lunch", share: 0.3 },
    { meal: "snack", label: "Snack 2", share: 0.1 },
    { meal: "dinner", label: "Dinner", share: 0.28 },
  ],
};
export const MEAL_COUNTS = [2, 3, 4, 5] as const;

/** The meals of a day: what goes where, and how much of the day each one is. */
export function mealPattern(meals: number) {
  return PATTERNS[Math.min(5, Math.max(2, Math.round(meals)))];
}

// ---------- which food fits which meal ----------

type Kind = "breakfast" | "main" | "snack";
const BREAKFAST_GRAINS = /oat|bread|toast|roll|muesli|cornflakes|croissant|bagel|brötchen|pretzel|crispbread/i;
const SNACK_GRAINS = /bread|crispbread|rice cake|roll|bagel|pretzel/i;
const GROUPS: Record<Kind, string[]> = {
  breakfast: ["grains", "dairy", "eggs", "fruits", "nuts", "plant", "bakery"],
  main: ["grains", "beans", "meat", "fish", "eggs", "vegetables", "dairy", "plant", "frozen", "ready", "nuts"],
  snack: ["fruits", "dairy", "nuts", "plant", "bakery", "grains"],
};

function kindOf(meal: Meal): Kind {
  return meal === "breakfast" ? "breakfast" : meal === "snack" ? "snack" : "main";
}

/** Does a food fit a meal? Rice and pasta are for lunch and dinner, chicken is not breakfast, sweet buns are not dinner. */
export function fitsMeal(food: Food, meal: Meal): boolean {
  const kind = kindOf(meal);
  if (kind === "main" && /avocado/i.test(food.name)) return true; // a fruit that belongs on a plate
  if (!GROUPS[kind].includes(food.category)) return false;
  if (food.category === "grains" && kind === "breakfast") return BREAKFAST_GRAINS.test(food.name);
  if (food.category === "grains" && kind === "snack") return SNACK_GRAINS.test(food.name);
  if (food.category === "dairy" && kind === "main") return !/milk|whey|cream|buttermilk/i.test(food.name); // a glass of milk is not dinner
  return true;
}

/** What a food does in a meal: the protein part, the filling base (bread, rice, potatoes), a vegetable, a fruit. */
type Role = "protein" | "base" | "veg" | "fruit" | "other";

function roleOf(food: Food): Role {
  const n = food.per100g;
  if (food.category === "vegetables") return /potato|corn/i.test(food.name) ? "base" : "veg";
  if (food.category === "fruits") return "fruit";
  if (n.kcal > 0 && (n.protein * 4) / n.kcal >= 0.25) return "protein"; // a quarter of its calories from protein
  if (["grains", "bakery", "frozen", "ready"].includes(food.category)) return "base";
  return "other";
}

/** Foods that are part of a dish, not a dish: cream, seasoning, and protein powder unless you picked it yourself. */
const NOT_A_DISH = /cream(?! cheese)|whey|protein powder|onion|garlic|ginger|chilli|coriander leaves|lemon juice|tamarind/i;

// ---------- amounts ----------

/** The most of one food in one meal, in grams: a handful of nuts, a normal plate of the rest. */
function capGrams(food: Food): number {
  if (food.category === "nuts") return 40;
  if (food.category === "vegetables") return 300;
  return 400;
}

/**
 * The amounts a food can have in a plan: pieces one by one up to 3 (eggs, slices), other portions in halves up to 2
 * (1.5 bowls of rice, not 3), or 50 g steps for a food without portions. Never more than a normal plate of it.
 * With only two meals a day, each meal is bigger: one more piece, or up to 3 portions.
 */
export function amountsFor(food: Food, big = false): Amount[] {
  const portion = food.portions[0];
  const cap = capGrams(food) * (big ? 1.4 : 1);
  if (!portion || portion[1] <= 0) {
    const out: Amount[] = [];
    for (let g = 50; g <= Math.min(cap, 300); g += 50) out.push({ unit: food.base ?? "g", quantity: g });
    return out;
  }
  const step = portionStep(portion[0]);
  const most = (step === 1 ? 3 : 2) + (big ? 1 : 0);
  const out: Amount[] = [];
  for (let q = step; q <= most && (q * portion[1] <= cap || out.length === 0); q += step) out.push({ unit: portion[0], quantity: q });
  return out;
}

// ---------- the search ----------

/** A small random number maker with a seed, so the same seed gives the same plan. */
function randomFrom(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Choice {
  food: number; // index in the candidates
  step: number; // index in its amounts
}

interface Candidate {
  food: Food;
  role: Role;
  amounts: Amount[];
  values: MacroSet[]; // the nutrients of every amount
}

const NONE: MacroSet = { kcal: 0, protein: 0, fat: 0, fiber: 0, carbs: 0 };

function macros(n: Nutrients): MacroSet {
  return { kcal: n.kcal, protein: n.protein, fat: n.fat, fiber: n.fiber ?? 0, carbs: n.carbs };
}

function add(a: MacroSet, b: MacroSet, k = 1): MacroSet {
  return { kcal: a.kcal + b.kcal * k, protein: a.protein + b.protein * k, fat: a.fat + b.fat * k, fiber: a.fiber + b.fiber * k, carbs: a.carbs + b.carbs * k };
}

/**
 * How far a day is from the goal (0 = right on it). Calories count most. Protein and fibre may be higher
 * (they are goals, not limits), fat and carbs may be a little lower. Each meal should be about its share,
 * and look like a meal: lunch and dinner with a protein part, one base and a vegetable.
 */
function distance(total: MacroSet, goal: MacroSet, mealKcal: number[], shares: number[], plan: Choice[][], pool: Candidate[], kinds: Kind[]): number {
  const big = kinds.length <= 2; // two meals a day: each one may have a food more
  const rel = (k: MacroKey) => (goal[k] > 0 ? (total[k] - goal[k]) / goal[k] : 0);
  const sq = (x: number) => x * x;
  let d = 4 * sq(rel("kcal"));
  const p = rel("protein");
  d += p < 0 ? 3 * sq(p) : 0.4 * sq(Math.max(0, p - 0.3));
  const f = rel("fiber");
  d += f < 0 ? 2 * sq(f) : 0.2 * sq(Math.max(0, f - 0.5));
  const fat = rel("fat");
  d += fat > 0 ? 1.4 * sq(fat) : 0.8 * sq(fat);
  const c = rel("carbs");
  d += c > 0 ? 1.2 * sq(c) : 0.8 * sq(c);
  // each meal about its share of the day
  mealKcal.forEach((k, i) => (d += 0.6 * sq((k - shares[i] * goal.kcal) / Math.max(goal.kcal, 1))));
  // small things that make a plan nicer to eat: not too many foods, not the same food twice in a day, real meals
  const seen = new Set<number>();
  plan.forEach((meal, m) => {
    d += Math.max(0, meal.length - (kinds[m] === "snack" ? 2 : big ? 4 : 3)) * 0.02;
    let bases = 0;
    let fruit = 0;
    let protein = false;
    let veg = false;
    for (const c2 of meal) {
      if (seen.has(c2.food)) d += 0.04;
      seen.add(c2.food);
      const role = pool[c2.food].role;
      if (role === "base") bases++;
      if (role === "fruit") fruit += c2.step + 1;
      if (role === "protein") protein = true;
      if (role === "veg") veg = true;
      if (["frozen", "ready"].includes(pool[c2.food].food.category)) d += 0.01; // fresh first
    }
    d += Math.max(0, bases - 1) * 0.05 + Math.max(0, fruit - 2) * 0.03;
    if (kinds[m] === "main") d += (protein ? 0 : 0.06) + (veg ? 0 : 0.05) + (bases ? 0 : 0.02);
    if (kinds[m] === "breakfast") d += protein ? 0 : 0.02;
  });
  return d;
}

/** The foods a plan may use. */
export function planFoods(foods: readonly Food[], wishes: PlanWishes): Food[] {
  return foods.filter(
    (f) =>
      isIdeaFood(f) &&
      matchesDiet(f.diet, wishes.diet) &&
      !wishes.dislikes.includes(f.id) &&
      !wishes.dislikes.includes(f.category) &&
      (wishes.likes.length === 0 ? !NOT_A_DISH.test(f.name) : wishes.likes.includes(f.id)),
  );
}

/** Is a total close enough to the goal for one nutrient? */
export function closeEnough(key: MacroKey, got: number, want: number): boolean {
  if (want <= 0) return true;
  if (key === "protein" || key === "fiber") return got >= want * 0.9;
  return Math.abs(got - want) <= want * 0.1;
}

/**
 * Plans a day (or what is left of it) for these goals. `seed` = which of the many good plans.
 * `skip` = meals that already have food: the plan fills the others, and they share the day between them.
 */
export function planDay(foods: readonly Food[], goal: MacroSet, wishes: PlanWishes, seed = 1, skip: readonly Meal[] = []): DayPlan | null {
  const open = mealPattern(wishes.meals).filter((p) => !skip.includes(p.meal));
  const whole = open.reduce((s, p) => s + p.share, 0);
  // every meal has food already but there is still room: one more snack for the rest
  const pattern = open.length ? open.map((p) => ({ ...p, share: p.share / whole })) : [{ meal: "snack" as Meal, label: "Snack", share: 1 }];
  const usable = planFoods(foods, wishes);
  const pool: Candidate[] = usable.map((food) => {
    const amounts = amountsFor(food, pattern.length <= 2);
    return { food, role: roleOf(food), amounts, values: amounts.map((a) => macros(amountNutrients({ kind: "food", food }, a))) };
  });
  if (goal.kcal < 150 || pool.length === 0) return null;
  const all = pool.map((_c, i) => i);
  // the foods that fit each meal; when none of your foods fits a meal, any of them may go there
  const perMeal = pattern.map(({ meal }) => {
    const fitting = all.filter((i) => fitsMeal(pool[i].food, meal));
    return fitting.length ? fitting : all;
  });

  const random = randomFrom(seed * 7919 + wishes.meals);
  const shares = pattern.map((p) => p.share);
  const kinds = pattern.map((p) => kindOf(p.meal));
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];

  /** The totals of a plan: the day, and every meal on its own. */
  const sums = (plan: Choice[][]) => {
    const mealKcal: number[] = [];
    let total = NONE;
    for (const meal of plan) {
      let k = 0;
      for (const c of meal) {
        const v = pool[c.food].values[c.step];
        total = add(total, v);
        k += v.kcal;
      }
      mealKcal.push(k);
    }
    return { total, mealKcal };
  };
  const score = (plan: Choice[][]) => {
    const { total, mealKcal } = sums(plan);
    return distance(total, goal, mealKcal, shares, plan, pool, kinds);
  };

  /** A first plan: lunch and dinner with a protein part, a base and a vegetable; breakfast with a base and a protein part. */
  const start = (): Choice[][] =>
    perMeal.map((list, m) => {
      const withRole = (role: Role) => list.filter((i) => pool[i].role === role);
      const wanted: Role[] = kinds[m] === "main" ? ["protein", "base", "veg"] : kinds[m] === "breakfast" ? ["base", "protein"] : ["fruit"];
      const meal: Choice[] = [];
      for (const role of wanted) {
        const options = withRole(role);
        if (options.length) meal.push({ food: pick(options), step: 0 });
      }
      if (!meal.length) meal.push({ food: pick(list), step: 0 });
      return meal;
    });

  /** One small random change to a copy of the plan. */
  const change = (plan: Choice[][]): Choice[][] => {
    const next = plan.map((meal) => meal.map((c) => ({ ...c })));
    const m = Math.floor(random() * next.length);
    const meal = next[m];
    const r = random();
    if (r < 0.5 && meal.length) {
      const c = pick(meal); // one portion more or less
      const steps = pool[c.food].amounts.length;
      c.step = Math.min(steps - 1, Math.max(0, c.step + (random() < 0.5 ? -1 : 1)));
    } else if (r < 0.75 && meal.length) {
      const c = pick(meal); // another food
      c.food = pick(perMeal[m]);
      c.step = Math.min(c.step, pool[c.food].amounts.length - 1);
    } else if (r < 0.88 && meal.length < 4) {
      meal.push({ food: pick(perMeal[m]), step: 0 }); // one food more
    } else if (meal.length > 1) {
      meal.splice(Math.floor(random() * meal.length), 1); // one food less
    }
    return next;
  };

  let best: Choice[][] = start();
  let bestScore = score(best);
  for (let round = 0; round < 4; round++) {
    let plan = round === 0 ? best : start();
    let now = score(plan);
    for (let i = 0; i < 1600; i++) {
      const next = change(plan);
      const s = score(next);
      if (s <= now) {
        plan = next;
        now = s;
      }
    }
    if (now < bestScore) {
      best = plan;
      bestScore = now;
    }
  }

  // the same food twice in one meal becomes one bigger amount where possible
  const meals: PlanMeal[] = best.map((meal, m) => {
    const merged = new Map<number, Choice>();
    for (const c of meal) {
      const had = merged.get(c.food);
      if (had) had.step = Math.min(pool[c.food].amounts.length - 1, had.step + c.step + 1);
      else merged.set(c.food, { ...c });
    }
    return {
      meal: pattern[m].meal,
      label: pattern[m].label,
      items: [...merged.values()].map((c) => {
        const { food, amounts } = pool[c.food];
        return { food, amount: amounts[c.step], nutrients: amountNutrients({ kind: "food", food }, amounts[c.step]) };
      }),
    };
  });
  let totals = NONE;
  for (const meal of meals) for (const item of meal.items) totals = add(totals, macros(item.nutrients));
  const misses: Miss[] = (["kcal", "protein", "fiber", "fat", "carbs"] as const)
    .filter((k) => !closeEnough(k, totals[k], goal[k]))
    .map((key) => ({ key, got: totals[key], want: goal[key] }));
  return { meals, totals, misses, helpers: helpersFor(misses, foods, wishes) };
}

/**
 * Foods that would close the biggest gap: for too little protein or fibre the foods with the most of it per calorie,
 * for too few calories the foods with the most calories in a normal portion. Only foods that pass the diet and
 * the "never" list, and that are not used yet.
 */
function helpersFor(misses: Miss[], foods: readonly Food[], wishes: PlanWishes): Food[] {
  // protein first, then fibre, then calories: the gap that matters most for the plan
  const gap = (["protein", "fiber", "kcal"] as const).map((key) => misses.find((m) => m.key === key && m.got < m.want)).find(Boolean);
  if (!gap) return [];
  const open = planFoods(foods, { ...wishes, likes: [] }).filter((f) => !wishes.likes.includes(f.id));
  const per100 = (f: Food) => macros(f.per100g);
  const value = (f: Food) => {
    const n = per100(f);
    if (gap.key === "kcal") return amountsFor(f).length ? macros(amountNutrients({ kind: "food", food: f }, amountsFor(f)[0])).kcal : 0;
    return n[gap.key] / Math.max(n.kcal, 1);
  };
  return open.sort((a, b) => value(b) - value(a)).slice(0, 2);
}
