/**
 * ideas.ts - "what can I eat?": foods that fit what is still missing today.
 *
 * Simple maths, no AI: a food is a good idea when one normal portion gives a lot of the protein and fibre you still
 * need and costs few of the calories you have left. Only food you can eat as it is (nothing raw or dry),
 * only what passes your diet filter, and nothing you marked as "I don't eat this".
 */
import { amountNutrients, defaultAmount, type Amount } from "./amount";
import { matchesDiet, type DietFilter } from "./diet";
import type { Food, Nutrients } from "./types";

/** What is still open today. Protein and fibre are goals, calories are the room. */
export interface Left {
  kcal: number;
  protein: number;
  fiber: number;
}

export interface Idea {
  food: Food;
  amount: Amount;
  nutrients: Nutrients;
  score: number;
}

/** Categories that are not "food for your goals": drinks, oils and sweets. */
const NEVER = ["drinks", "hotdrinks", "oils", "snacks", "other"];
/** Vegetables people do eat raw (the others count as ingredients). */
const RAW_IS_FINE = /carrot|cucumber|tomato|lettuce|capsicum|spinach, cooked/i;
const MIN_KCAL_ROOM = 60; // under this there is no room for a portion worth suggesting
const PER_CATEGORY = 2; // a varied list
const ONE_MEAL = { protein: 35, fiber: 12 }; // a pair aims at one good meal, not at a whole day

/** Can this be eaten as it is, and is it a food for your goals? */
export function isIdeaFood(food: Food): boolean {
  if (food.raw || NEVER.includes(food.category)) return false;
  if (food.portions.length === 0) return false;
  if (/\braw\b/i.test(food.name) && food.category === "vegetables" && !RAW_IS_FINE.test(food.name)) return false;
  return true;
}

/** How well one portion helps: the share of the missing protein and fibre it gives, per share of the calories it costs. */
function scoreOf(n: Nutrients, left: Left): number {
  const part = (gives: number, needs: number) => (needs > 0.5 ? Math.min(gives / needs, 1) : 0);
  const gain = part(n.protein, left.protein) + part(n.fiber ?? 0, left.fiber);
  if (gain < 0.06) return 0;
  return gain / (n.kcal / left.kcal + 0.15); // + 0.15: otherwise a lettuce leaf with almost no calories always wins
}

/** The best ideas for what is left, best first and varied. */
export function foodIdeas(foods: Food[], left: Left, diet: DietFilter, dislikes: string[], count = 6): Idea[] {
  if (left.kcal < MIN_KCAL_ROOM || (left.protein <= 0.5 && left.fiber <= 0.5)) return [];
  const ideas: Idea[] = [];
  for (const food of foods) {
    if (!isIdeaFood(food) || !matchesDiet(food.diet, diet)) continue;
    if (dislikes.includes(food.id) || dislikes.includes(food.category)) continue;
    const amount = defaultAmount({ kind: "food", food });
    const nutrients = amountNutrients({ kind: "food", food }, amount);
    if (nutrients.kcal > left.kcal) continue;
    const score = scoreOf(nutrients, left);
    if (score > 0) ideas.push({ food, amount, nutrients, score });
  }
  ideas.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name));
  const perCategory = new Map<string, number>();
  return ideas
    .filter((i) => {
      const n = perCategory.get(i.food.category) ?? 0;
      perCategory.set(i.food.category, n + 1);
      return n < PER_CATEGORY;
    })
    .slice(0, count);
}

/**
 * Pairs of foods that together close most of the gap, best first. A food is in one pair only, so the next pair is
 * really another idea. The two come from different categories (not lentils with lentils).
 */
export function ideaPairs(foods: Food[], left: Left, diet: DietFilter, dislikes: string[], count = 4): Idea[][] {
  const singles = foodIdeas(foods, left, diet, dislikes, 24);
  const part = (gives: number, needs: number) => (needs > 0.5 ? Math.min(gives / needs, 1) : 0);
  const needs = { protein: Math.min(left.protein, ONE_MEAL.protein), fiber: Math.min(left.fiber, ONE_MEAL.fiber) };
  const pairs: { pair: Idea[]; value: number }[] = [];
  singles.forEach((a, i) => {
    for (const b of singles.slice(i + 1)) {
      const kcal = a.nutrients.kcal + b.nutrients.kcal;
      if (a.food.category === b.food.category || kcal > left.kcal) continue;
      const protein = part(a.nutrients.protein + b.nutrients.protein, needs.protein);
      const fiber = part((a.nutrients.fiber ?? 0) + (b.nutrients.fiber ?? 0), needs.fiber);
      pairs.push({ pair: [a, b], value: protein + fiber - 0.5 * (kcal / Math.min(left.kcal, 800)) });
    }
  });
  pairs.sort((x, y) => y.value - x.value);
  const used = new Set<string>();
  const out: Idea[][] = [];
  for (const { pair } of pairs) {
    if (out.length === count) break;
    if (pair.some((i) => used.has(i.food.id))) continue;
    pair.forEach((i) => used.add(i.food.id));
    out.push(pair);
  }
  return out.length ? out : singles.slice(0, 1).map((i) => [i]);
}
