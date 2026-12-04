/**
 * dayplan.ts - "Plan my day": a whole day of food that fits the targets (calories, protein, fibre, fat, carbs),
 * made of meals people really eat.
 *
 * Every meal follows a meal type with parts, like "Porridge" = oats + milk + fruit (+ seeds), or "Warm plate" =
 * a protein part + rice, pasta or potatoes + a vegetable. Each part gets ONE food in a normal amount (so never two
 * yogurts in one breakfast). Breakfast, lunch, dinner and snacks have their own types, and the wishes decide which
 * ones are used (which breakfasts, a warm meal at lunch, at dinner or both, coffee or tea with or without milk).
 *
 * This is the "diet problem": choose foods and amounts so that several sums land near their targets at once.
 * No AI and no library: a small search that runs on the phone in a few milliseconds. It starts with a random fitting
 * meal of each kind, then makes many small changes (an amount up or down, another food for a part, a part on or off,
 * another meal type) and keeps a change when the day gets closer. A seed makes it repeatable: "New suggestion" = a new seed.
 * Close enough = calories, fat and carbs within 10%, protein and fibre at least 90% (more of those two is fine).
 * When the chosen foods can not get there, the plan says so and names foods that would help.
 */
import { amountInBase, amountNutrients, portionStep, type Amount } from "./amount";
import { matchesDiet, type DietFilter } from "./diet";
import { isIdeaFood } from "./ideas";
import type { MacroSet } from "./targets";
import type { Food, Meal, Nutrients } from "./types";

export type MacroKey = keyof MacroSet;

export interface PlanItem {
  food: Food;
  amount: Amount;
  nutrients: Nutrients;
  drink?: boolean; // the morning coffee or tea (and its milk): a wish, not a part of the meal maths
}

export interface PlanMeal {
  meal: Meal; // where it goes in the log
  label: string; // "Breakfast", "Snack 1" ...
  type: string; // the meal type: "Porridge", "Warm plate" ...; "From your foods" when no type fits your foods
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
  notes: string[]; // honest notes, like "Your foods make no full breakfast"
}

export type WarmMeal = "lunch" | "dinner" | "both";
export type MorningDrink = "coffee" | "tea" | "none";

export interface PlanWishes {
  meals: number; // meals per day, 2 to 5
  diet: DietFilter;
  dislikes: string[]; // food ids and whole groups that are never suggested
  likes: string[]; // food ids and whole groups ("fruits"); empty = any food
  breakfasts?: string[]; // the breakfast types that may be used (missing = all)
  warm?: WarmMeal; // where the warm meal is (missing = both)
  drink?: MorningDrink; // the morning drink (missing = none)
  drinkMilk?: boolean; // with milk
}

// ---------- the meals of a day ----------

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

// ---------- what a food is in a meal ----------

/** The part a food can play in a meal. */
export type FoodKind =
  | "bread" | "cereal" | "milk" | "yogurt" | "cheese" | "egg" | "coldcut" | "spread" | "fruit" | "veg"
  | "starch" | "protein" | "legume" | "nuts" | "seeds" | "avocado" | "ready" | "pastry";

/** Seasoning, cooking things and protein powder: part of a dish, never planned as a food of their own. */
const NOT_A_DISH = /cream(?! cheese)|whey|protein powder|onion|garlic|ginger|chilli|coriander|lemon juice|tamarind|cumin|fennel|fenugreek|mustard|caraway|poppy|coconut|ice cream/i;

/**
 * What a food is in a meal, from its group and name, or null when it is not planned at all (raw or dry food,
 * oil, sweets, drinks, seasoning). Works for the built-in foods and your own ones.
 */
export function foodKind(food: Food): FoodKind | null {
  if (!isIdeaFood(food) || NOT_A_DISH.test(food.name)) return null;
  const n = food.name.toLowerCase();
  switch (food.category) {
    case "fruits":
      return /avocado/.test(n) ? "avocado" : "fruit";
    case "vegetables":
      return /potato/.test(n) ? "starch" : "veg";
    case "grains":
    case "bakery":
      if (/oat|muesli|müsli|cornflakes|granola/.test(n)) return "cereal";
      if (/croissant|pastry|doughnut|berliner|turnover|swirl|cake|bun|franzbr/.test(n)) return "pastry";
      if (/rice|pasta|noodle|couscous|quinoa|spätzle|gnocchi/.test(n)) return "starch";
      return "bread";
    case "dairy":
      // yogurt first: "Curd / yogurt, whole milk" is a yogurt, not a milk
      if (/yogurt|yoghurt|curd|skyr|quark|cottage|pudding/.test(n)) return "yogurt";
      if (/milk|kefir|ayran|drink/.test(n)) return "milk";
      return "cheese";
    case "eggs":
      return "egg";
    case "meat":
      return /ham|salami|slices|lyoner|fleischwurst|leberwurst|liver sausage|cold cut/.test(n) ? "coldcut" : "protein";
    case "fish":
      return /smoked/.test(n) ? "coldcut" : "protein";
    case "plant":
      if (/milk|drink/.test(n)) return "milk";
      if (/hummus|spread|ajvar/.test(n)) return "spread";
      return "protein";
    case "beans":
      return "legume";
    case "nuts":
      if (/butter|tahini|spread/.test(n)) return "spread";
      if (/seed|chia|flax|hemp|sesame/.test(n)) return "seeds";
      return "nuts";
    case "frozen":
    case "ready":
      if (/fries|croquette|kroketten|rösti|hash brown|spätzle|gnocchi|potato salad/.test(n)) return "starch";
      if (/vegetable|spinach|peas/.test(n)) return "veg";
      if (/stick|nugget|wing|chicken|fish|falafel|burger|schnitzel/.test(n)) return "protein";
      return "ready";
    default:
      return null;
  }
}

/** The normal amount of one part, in grams: [least, most]. */
const GRAMS: Record<FoodKind, [number, number]> = {
  bread: [30, 150], cereal: [30, 90], milk: [100, 260], yogurt: [100, 200], cheese: [20, 75], egg: [45, 180],
  coldcut: [20, 90], spread: [15, 45], fruit: [80, 300], veg: [50, 300], starch: [100, 350], protein: [80, 250],
  legume: [100, 300], nuts: [15, 40], seeds: [8, 25], avocado: [60, 201], ready: [150, 400], pastry: [40, 110],
};
/** With two meals a day each meal is bigger: these parts may be about a third more. */
const GROWS: FoodKind[] = ["bread", "starch", "protein", "legume", "ready"];

/**
 * The amounts a food can have as a part: whole pieces (eggs, slices, roti) or half portions (bowls, glasses),
 * all inside the normal grams of its kind. A food without portions goes in 25 g steps.
 */
export function partAmounts(food: Food, kind: FoodKind, range: [number, number] = GRAMS[kind], big = false): Amount[] {
  // dried fruit and hard cheese are eaten by the spoon, not by the bowl
  const [least, most0] = kind === "fruit" && /raisin|date|dried/i.test(food.name) ? [20, 60] : /parmesan/i.test(food.name) ? [5, 20] : range;
  // never more than 3 eggs in one meal, however big the meal
  const most = Math.min(most0 * (big && GROWS.includes(kind) ? 1.35 : 1), kind === "egg" ? 160 : Infinity);
  const portion = food.portions[0];
  const out: Amount[] = [];
  if (!portion || portion[1] <= 0) {
    for (let g = Math.ceil(least / 25) * 25; g <= most; g += 25) out.push({ unit: food.base ?? "g", quantity: g });
    return out.length ? out : [{ unit: food.base ?? "g", quantity: least }];
  }
  // small portions of vegetables and nuts (a mushroom, a bowl of lettuce leaves, a Brazil nut) read better in grams
  // than as "16 x medium" or "3.5 x bowl of leaves"; whole pieces like a carrot stay pieces
  if ((kind === "veg" && portion[1] < 60 && portionStep(portion[0]) < 1) || (portion[1] < 30 && (kind === "veg" || kind === "nuts"))) {
    const by = kind === "nuts" ? 5 : 25;
    for (let g = Math.ceil(least / by) * by; g <= most; g += by) out.push({ unit: food.base ?? "g", quantity: g });
    if (out.length) return out;
  }
  const step = portionStep(portion[0]);
  for (let q = step; q * portion[1] <= most + 0.5; q += step) {
    if (q * portion[1] >= least - 0.5) out.push({ unit: portion[0], quantity: q });
  }
  return out.length ? out : [{ unit: portion[0], quantity: step }]; // a portion bigger than "most": the smallest one
}

// ---------- meal types ----------

interface Part {
  kinds: FoodKind[];
  optional?: true;
  match?: RegExp; // only foods with this in their name (oats for overnight oats, roti or rice with dal)
  grams?: [number, number]; // another normal amount than the kind's
}

interface MealType {
  id: string;
  label: string;
  slot: "breakfast" | "main" | "snack";
  warm?: boolean; // lunch and dinner: a warm meal, or a cold one (bread dinner, salad)
  parts: Part[];
}

/** Vegetables people eat at breakfast (and any fruit): tomato and cucumber with bread or eggs, not broccoli. */
const BREAKFAST_SIDE = /tomato|cucumber|capsicum|pepper|carrot|radish|spinach|mushroom|avocado|^(?!.*(broccoli|cauliflower|cabbage|beetroot|pumpkin|beans|peas|okra|gourd|brinjal|leek|zucchini|corn|vegetables|lettuce|onion|potato))/i;

export const MEAL_TYPES: readonly MealType[] = [
  // breakfast
  { id: "bread", label: "Bread breakfast", slot: "breakfast", parts: [
    { kinds: ["bread"], match: /^(?!.*(naan|roti|chapati))/i, grams: [55, 150] }, // 2 slices or a roll at least
    { kinds: ["cheese", "coldcut", "egg", "spread"], grams: [15, 55] }, // a normal topping, not 3 slices of cheese on 1 slice of bread
    { kinds: ["fruit", "veg"], optional: true, match: BREAKFAST_SIDE, grams: [60, 200] },
  ] },
  { id: "porridge", label: "Porridge", slot: "breakfast", parts: [
    { kinds: ["cereal"] },
    { kinds: ["milk"], grams: [125, 260] },
    { kinds: ["fruit"], grams: [60, 200] },
    { kinds: ["nuts", "seeds"], optional: true },
  ] },
  { id: "overnight", label: "Overnight oats", slot: "breakfast", parts: [
    { kinds: ["cereal"], match: /oat/i },
    { kinds: ["milk", "yogurt"], grams: [100, 200] },
    { kinds: ["fruit"], grams: [60, 200] },
    { kinds: ["seeds"] },
  ] },
  { id: "bowl", label: "Yogurt bowl", slot: "breakfast", parts: [
    { kinds: ["yogurt"], grams: [120, 200] },
    { kinds: ["cereal"], grams: [25, 60] },
    { kinds: ["fruit"], grams: [60, 200] },
    { kinds: ["nuts", "seeds"], optional: true },
  ] },
  { id: "eggs", label: "Eggs", slot: "breakfast", parts: [
    { kinds: ["egg"], grams: [90, 180] },
    { kinds: ["bread"], match: /^(?!.*(naan|roti|chapati))/i, grams: [30, 100] },
    { kinds: ["veg", "avocado"], optional: true, match: BREAKFAST_SIDE, grams: [50, 120] },
  ] },
  // lunch and dinner
  { id: "plate", label: "Warm plate", slot: "main", warm: true, parts: [
    { kinds: ["protein", "egg"], grams: [100, 250] }, // a real portion: at least 100 g, or 2 eggs
    { kinds: ["starch"] },
    { kinds: ["veg"], grams: [80, 250] },
    { kinds: ["veg"], optional: true, grams: [50, 120] },
  ] },
  { id: "quark", label: "Potatoes with quark", slot: "main", warm: true, parts: [
    { kinds: ["starch"], match: /^potato/i, grams: [170, 400] }, // Pellkartoffeln mit Quark: real potatoes
    { kinds: ["yogurt"], match: /quark|cottage|skyr/i, grams: [125, 250] },
    { kinds: ["veg"], optional: true, grams: [50, 200] },
  ] },
  { id: "dal", label: "Dal with rice or roti", slot: "main", warm: true, parts: [
    { kinds: ["legume"] },
    { kinds: ["starch", "bread"], match: /rice|roti|chapati|naan|flatbread|pita/i },
    { kinds: ["veg"], grams: [80, 200] },
    { kinds: ["yogurt"], optional: true, match: /curd|yogurt|yoghurt|raita/i, grams: [75, 150] },
  ] },
  { id: "ready", label: "Ready meal and salad", slot: "main", warm: true, parts: [
    { kinds: ["ready"] },
    { kinds: ["veg"], grams: [50, 200] },
  ] },
  { id: "abendbrot", label: "Bread dinner", slot: "main", warm: false, parts: [
    { kinds: ["bread"], match: /^(?!.*(naan|roti|chapati))/i, grams: [55, 160] },
    { kinds: ["cheese", "coldcut", "spread", "egg"], grams: [20, 110] },
    { kinds: ["veg"], grams: [50, 250] },
    { kinds: ["yogurt"], optional: true, grams: [75, 150] },
  ] },
  { id: "salad", label: "Salad bowl", slot: "main", warm: false, parts: [
    { kinds: ["veg"], grams: [80, 250] },
    { kinds: ["veg", "avocado"], grams: [50, 150] },
    { kinds: ["protein", "egg", "cheese", "legume"] },
    { kinds: ["bread", "starch"], optional: true, grams: [30, 200] },
    { kinds: ["seeds", "nuts"], optional: true },
  ] },
  // snacks
  { id: "fruit", label: "Fruit", slot: "snack", parts: [{ kinds: ["fruit"] }, { kinds: ["fruit"], optional: true, grams: [60, 150] }] },
  { id: "nuts", label: "Nuts and fruit", slot: "snack", parts: [{ kinds: ["nuts"] }, { kinds: ["fruit"], optional: true, grams: [60, 150] }] },
  { id: "yogurt", label: "Yogurt and fruit", slot: "snack", parts: [{ kinds: ["yogurt"], grams: [100, 200] }, { kinds: ["fruit"], optional: true, grams: [60, 150] }] },
  { id: "toast", label: "Bread with a topping", slot: "snack", parts: [{ kinds: ["bread"], grams: [25, 70] }, { kinds: ["cheese", "spread", "coldcut"], grams: [15, 40] }] },
];

/** How a missing part is named in a note. */
const LACK_WORDS: Record<FoodKind, string> = {
  bread: "bread", cereal: "oats or muesli", milk: "milk", yogurt: "yogurt or quark", cheese: "a topping (cheese, ham, egg or a spread)",
  egg: "eggs", coldcut: "a topping", spread: "a topping", fruit: "fruit", veg: "a vegetable", starch: "rice, pasta or potatoes",
  protein: "meat, fish, eggs or tofu", legume: "beans or lentils", nuts: "nuts", seeds: "seeds", avocado: "avocado", ready: "a ready meal",
  pastry: "pastry",
};

/** The breakfast types, for the wishes. */
export const BREAKFAST_TYPES = MEAL_TYPES.filter((t) => t.slot === "breakfast").map((t) => ({ id: t.id, label: t.label }));

/** The first word of a food's name: "Spinach, cooked" and "Spinach, frozen, cooked" are both spinach. */
function baseOf(food: Food): string {
  return food.name.toLowerCase().split(/[ ,(/]/)[0].replace(/s$/, "").replace(/oe$/, "o"); // tomatoes = tomato, eggs = egg
}

function slotOf(meal: Meal): MealType["slot"] {
  return meal === "breakfast" ? "breakfast" : meal === "snack" ? "snack" : "main";
}

/** The meal types a meal may have with these wishes: the chosen breakfasts, warm or cold for lunch and dinner. */
function typesFor(meal: Meal, wishes: PlanWishes): MealType[] {
  const slot = slotOf(meal);
  return MEAL_TYPES.filter((t) => {
    if (t.slot !== slot) return false;
    if (slot === "breakfast") return !wishes.breakfasts || wishes.breakfasts.length === 0 || wishes.breakfasts.includes(t.id);
    if (slot !== "main") return true;
    const warm = wishes.warm ?? "both";
    const wantWarm = warm === "both" || warm === meal;
    return t.warm === wantWarm;
  });
}

// ---------- the foods a plan may use ----------

/** The foods a plan may use: plannable, in the diet, not "never", and, when you picked foods you like, only those. */
export function planFoods(foods: readonly Food[], wishes: PlanWishes): Food[] {
  return foods.filter(
    (f) =>
      foodKind(f) !== null &&
      matchesDiet(f.diet, wishes.diet) &&
      !wishes.dislikes.includes(f.id) &&
      !wishes.dislikes.includes(f.category) &&
      (wishes.likes.length === 0 || wishes.likes.includes(f.id) || wishes.likes.includes(f.category)),
  );
}

/** Is a total close enough to the goal for one nutrient? */
export function closeEnough(key: MacroKey, got: number, want: number): boolean {
  if (want <= 0) return true;
  if (key === "protein" || key === "fiber") return got >= want * 0.9;
  return Math.abs(got - want) <= want * 0.1;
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

const NONE: MacroSet = { kcal: 0, protein: 0, fat: 0, fiber: 0, carbs: 0 };

function macros(n: Nutrients): MacroSet {
  return { kcal: n.kcal, protein: n.protein, fat: n.fat, fiber: n.fiber ?? 0, carbs: n.carbs };
}

function add(a: MacroSet, b: MacroSet): MacroSet {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, fat: a.fat + b.fat, fiber: a.fiber + b.fiber, carbs: a.carbs + b.carbs };
}

/** A food with its kind and the nutrients of every amount it can have in one part. */
interface Choice {
  food: number; // index in the pool
  step: number; // index in the amounts of this part
}

/** One meal of the plan: its type (index in its allowed types; -1 = made freely from your foods) and its parts. */
interface MealState {
  type: number;
  parts: (Choice | null)[]; // null = an optional part that is off
}

/**
 * How far a day is from the goal (0 = right on it). Calories count most. Protein and fibre may be higher
 * (they are goals, not limits), fat and carbs may be a little lower. Each meal should be about its share.
 */
function distance(total: MacroSet, goal: MacroSet, mealKcal: number[], shares: number[], repeats: number, ready: number): number {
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
  mealKcal.forEach((k, i) => (d += 0.6 * sq((k - shares[i] * goal.kcal) / Math.max(goal.kcal, 1))));
  return d + repeats * 0.035 + ready * 0.015; // not the same food twice a day, and fresh food first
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
  if (goal.kcal < 150 || usable.length === 0) return null;

  const big = pattern.length <= 2;
  const pool = usable.map((food) => ({ food, kind: foodKind(food)! }));
  const bases = [...new Set(pool.map((c) => baseOf(c.food)))];
  const baseIndex = (i: number) => bases.indexOf(baseOf(pool[i].food));
  const random = randomFrom(seed * 7919 + wishes.meals);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];

  // the morning drink: coffee or tea, black or with milk. Fixed, but its milk counts.
  const drinks = morningDrink(foods, wishes, pattern.some((p) => p.meal === "breakfast"));
  const drinkTotal = drinks.reduce((t, d) => add(t, macros(d.nutrients)), NONE);
  const drinkMeal = Math.max(0, pattern.findIndex((p) => p.meal === "breakfast"));

  // the meal types each meal may have, with the foods every part may use
  const notes: string[] = [];
  const amountsCache = new Map<string, { amounts: Amount[]; values: MacroSet[] }>();
  /** The amounts (and their nutrients) a food can have in one part. */
  const options = (foodIdx: number, part: Part) => {
    const key = `${foodIdx}|${part.kinds.join()}|${part.grams?.join() ?? ""}`;
    let found = amountsCache.get(key);
    if (!found) {
      const { food, kind } = pool[foodIdx];
      const amounts = partAmounts(food, kind, part.grams ?? GRAMS[kind], big);
      found = { amounts, values: amounts.map((a) => macros(amountNutrients({ kind: "food", food }, a))) };
      amountsCache.set(key, found);
    }
    return found;
  };
  const foodsFor = (part: Part) => pool.map((_c, i) => i).filter((i) => part.kinds.includes(pool[i].kind) && (!part.match || part.match.test(pool[i].food.name)));
  // A type may go without a part your foods do not have (overnight oats without fruit), as long as its first part
  // (the oats, the bread, the protein) and most of the others are there. Complete types win (see `missing` in score).
  const allowed = pattern.map((p) => {
    const types = typesFor(p.meal, wishes)
      .map((type) => {
        const f = type.parts.map(foodsFor);
        const needed = type.parts.filter((part) => !part.optional).length;
        const lacks = type.parts.filter((part, k) => !part.optional && f[k].length === 0);
        return { type, foods: f, missing: lacks.length, lacks, ok: f[0].length > 0 && needed - lacks.length >= Math.min(needed, 2) };
      })
      .filter((t) => t.ok);
    if (types.length === 0) notes.push(`Your foods make no full ${p.label.toLowerCase()}: this one is made from what you picked.`);
    return types;
  });
  // a meal without a fitting type is made freely: up to three parts of any of your foods
  const FREE: Part[] = [{ kinds: [...new Set(pool.map((c) => c.kind))] }, { kinds: [...new Set(pool.map((c) => c.kind))], optional: true }, { kinds: [...new Set(pool.map((c) => c.kind))], optional: true }];
  const partsOf = (m: number, state: MealState): Part[] => (state.type < 0 ? FREE : allowed[m][state.type].type.parts);
  const foodsOf = (m: number, state: MealState, k: number): number[] => (state.type < 0 ? pool.map((_c, i) => i) : allowed[m][state.type].foods[k]);

  /** A food for a part that is not in the meal yet: two different vegetables, not spinach twice (cooked and frozen). */
  const freshFood = (m: number, state: MealState, k: number): number | null => {
    const used = new Set(state.parts.filter((c, j) => c && j !== k).map((c) => baseOf(pool[c!.food].food)));
    const list = foodsOf(m, state, k).filter((i) => !used.has(baseOf(pool[i].food)));
    return list.length ? pick(list) : null;
  };
  /** A new meal: a type, and a food in a middle amount for every part (optional parts half of the time). */
  const newMeal = (m: number): MealState => {
    const state: MealState = { type: allowed[m].length ? Math.floor(random() * allowed[m].length) : -1, parts: [] };
    partsOf(m, state).forEach((part, k) => {
      if (part.optional && random() < 0.5) return void state.parts.push(null);
      const food = freshFood(m, state, k);
      if (food === null) return void state.parts.push(null);
      const n = options(food, part).amounts.length;
      state.parts.push({ food, step: Math.floor((n - 1) / 2) });
    });
    return state;
  };

  /** How good a plan is (lower is better). */
  const score = (plan: MealState[]) => {
    let total = drinkTotal;
    const mealKcal: number[] = [];
    const seen = new Map<number, number>();
    let ready = plan.reduce((s, state, m) => s + (state.type >= 0 ? allowed[m][state.type].missing * 3 : 0), 0); // a part missing: like 3 ready meals
    let eggGrams = 0;
    plan.forEach((state, m) => {
      let k = m === drinkMeal ? drinkTotal.kcal : 0;
      const parts = partsOf(m, state);
      state.parts.forEach((c, j) => {
        if (!c) return;
        const v = options(c.food, parts[j]).values[c.step];
        total = add(total, v);
        k += v.kcal;
        const base = baseIndex(c.food);
        seen.set(base, (seen.get(base) ?? 0) + 1);
        if (pool[c.food].kind === "ready") ready++;
        if (pool[c.food].kind === "egg") eggGrams += amountInBase(pool[c.food].food, options(c.food, parts[j]).amounts[c.step]);
      });
      mealKcal.push(k);
    });
    let repeats = 0;
    for (const times of seen.values()) repeats += times - 1; // the same food (or spinach in two forms) twice a day

    // yogurt, quark and cheese spread over the day: not at every meal
    const dairyMeals = plan.filter((state) => state.parts.some((c) => c && ["yogurt", "cheese"].includes(pool[c.food].kind))).length;
    repeats += Math.max(0, dairyMeals - 2) * 1.5;
    // about 4 eggs a day at most: one egg more costs more than the protein it brings
    const eggs = (Math.max(0, eggGrams - 200) / 50) * 0.15;
    return distance(total, goal, mealKcal, pattern.map((p) => p.share), repeats, ready) + eggs;
  };

  /** One small random change to a copy of the plan. */
  const change = (plan: MealState[]): MealState[] => {
    const next = plan.map((s) => ({ type: s.type, parts: s.parts.map((c) => (c ? { ...c } : null)) }));
    const m = Math.floor(random() * next.length);
    const state = next[m];
    const parts = partsOf(m, state);
    const k = Math.floor(random() * parts.length);
    const r = random();
    if (r < 0.08 && allowed[m].length > 1) {
      next[m] = newMeal(m); // another meal type
    } else if (r < 0.2 && parts[k].optional) {
      if (state.parts[k]) state.parts[k] = null; // an optional part off, or on
      else {
        const food = freshFood(m, state, k);
        if (food !== null) state.parts[k] = { food, step: 0 };
      }
    } else if (r < 0.45 && state.parts[k]) {
      const food = freshFood(m, state, k); // another food for this part
      if (food !== null) state.parts[k] = { food, step: Math.min(state.parts[k]!.step, options(food, parts[k]).amounts.length - 1) };
    } else if (state.parts[k]) {
      const c = state.parts[k]!; // an amount up or down
      const n = options(c.food, parts[k]).amounts.length;
      c.step = Math.min(n - 1, Math.max(0, c.step + (random() < 0.5 ? -1 : 1)));
    }
    return next;
  };

  let best = pattern.map((_p, m) => newMeal(m));
  let bestScore = score(best);
  for (let round = 0; round < 4; round++) {
    let plan = round === 0 ? best : pattern.map((_p, m) => newMeal(m));
    let now = score(plan);
    for (let i = 0; i < 1800; i++) {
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

  // the plan as meals and items
  const meals: PlanMeal[] = best.map((state, m) => {
    const parts = partsOf(m, state);
    const items: PlanItem[] = [];
    state.parts.forEach((c, j) => {
      if (!c) return;
      const { food } = pool[c.food];
      const amount = options(c.food, parts[j]).amounts[c.step];
      items.push({ food, amount, nutrients: amountNutrients({ kind: "food", food }, amount) });
    });
    if (m === drinkMeal) items.push(...drinks);
    return { meal: pattern[m].meal, label: pattern[m].label, type: state.type < 0 ? "From your foods" : allowed[m][state.type].type.label, items };
  });
  // say exactly what a meal is missing, and why: "Yogurt bowl without oats or muesli"
  best.forEach((state, m) => {
    if (state.type < 0) return;
    const { type, lacks } = allowed[m][state.type];
    if (lacks.length) notes.push(`${pattern[m].label}: ${type.label.toLowerCase()} without ${lacks.map((part) => LACK_WORDS[part.kinds[0]]).join(" and ")}, because it is not in your foods. Add it to fill the meal.`);
  });
  let totals = NONE;
  for (const meal of meals) for (const item of meal.items) totals = add(totals, macros(item.nutrients));
  const misses: Miss[] = (["kcal", "protein", "fiber", "fat", "carbs"] as const)
    .filter((k) => !closeEnough(k, totals[k], goal[k]))
    .map((key) => ({ key, got: totals[key], want: goal[key] }));
  return { meals, totals, misses, helpers: helpersFor(misses, foods, wishes), notes };
}

/**
 * The morning drink as items: one cup of coffee or tea, and 100 ml milk when wanted. A plant drink instead of milk
 * when the diet is vegan or milk is never suggested. Goes with breakfast (or the first meal when there is none).
 */
function morningDrink(foods: readonly Food[], wishes: PlanWishes, hasBreakfast: boolean): PlanItem[] {
  const drink = wishes.drink ?? "none";
  if (drink === "none" || !hasBreakfast) return [];
  const byName = (re: RegExp) => foods.find((f) => re.test(f.name) && !wishes.dislikes.includes(f.id));
  const cup = byName(drink === "coffee" ? /^Coffee, black/ : /^Black tea/);
  if (!cup || wishes.dislikes.includes(cup.category)) return [];
  const items: PlanItem[] = [];
  const cupAmount: Amount = cup.portions[0] ? { unit: cup.portions[0][0], quantity: 1 } : { unit: "ml", quantity: 200 };
  items.push({ food: cup, amount: cupAmount, nutrients: amountNutrients({ kind: "food", food: cup }, cupAmount), drink: true });
  if (wishes.drinkMilk) {
    const plantOnly = wishes.diet.show === "vegan" || wishes.dislikes.includes("dairy");
    const liked = foods.find((f) => wishes.likes.includes(f.id) && foodKind(f) === "milk" && (!plantOnly || f.category === "plant"));
    const milk = liked ?? byName(plantOnly ? /^Soy milk/ : /^Milk, low fat/);
    if (milk) {
      const amount: Amount = { unit: "ml", quantity: 100 };
      items.push({ food: milk, amount, nutrients: amountNutrients({ kind: "food", food: milk }, amount), drink: true });
    }
  }
  return items;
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
  const open = planFoods(foods, { ...wishes, likes: [] }).filter((f) => !wishes.likes.includes(f.id) && !wishes.likes.includes(f.category));
  const value = (f: Food) => {
    const n = macros(f.per100g);
    if (gap.key === "kcal") return n.kcal * Math.min(1, amountInBase(f, { unit: f.portions[0]?.[0] ?? "g", quantity: 1 }) / 100);
    return n[gap.key] / Math.max(n.kcal, 1);
  };
  return open.sort((a, b) => value(b) - value(a)).slice(0, 2);
}
