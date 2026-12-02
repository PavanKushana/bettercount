/**
 * foodEdits.ts - your changes to built-in foods.
 *
 * The original is never touched. Only the fields that differ are saved, and they are put on top when the app
 * starts. So Reset is simply deleting the change, and a later app update (a new portion, a corrected number)
 * still reaches every field you did not change yourself.
 */
import type { Food, FoodChanges, FoodEdit, Nutrients } from "./types";

type Key = keyof Nutrients;

/** Are two simple values or lists the same? (JSON text is enough for short lists of words and numbers.) */
function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** What you changed, or null when nothing differs from the original. */
export function changesBetween(original: Food, now: Food): FoodChanges | null {
  const c: FoodChanges = {};
  if (now.name !== original.name) c.name = now.name;
  if ((now.brand ?? "") !== (original.brand ?? "")) c.brand = now.brand ?? "";
  if ((now.barcode ?? "") !== (original.barcode ?? "")) c.barcode = now.barcode ?? "";
  if (now.category !== original.category) c.category = now.category;
  if ((now.diet ?? "unknown") !== (original.diet ?? "unknown")) c.diet = now.diet;
  if (!same(now.aliases, original.aliases)) c.aliases = now.aliases;
  if (!same(now.portions, original.portions)) c.portions = now.portions;

  const per100g: Record<string, number | null> = {};
  for (const key of Object.keys(now.per100g) as Exclude<Key, "fiberPartial">[]) {
    const value = now.per100g[key] ?? null;
    if (value !== (original.per100g[key] ?? null)) per100g[key] = value;
  }
  if (Object.keys(per100g).length > 0) c.per100g = per100g as Partial<Nutrients>;
  return Object.keys(c).length > 0 ? c : null;
}

/** The food as you see it: the original with your changes on top. */
export function applyEdit(original: Food, edit: FoodEdit): Food {
  const { per100g, brand, barcode, ...rest } = edit.changes;
  return {
    ...original,
    ...rest,
    brand: brand === undefined ? original.brand : brand || undefined,
    barcode: barcode === undefined ? original.barcode : barcode || undefined,
    per100g: { ...original.per100g, ...per100g },
    edited: true,
  };
}
