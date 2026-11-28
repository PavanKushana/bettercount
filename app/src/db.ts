/**
 * db.ts - the on-phone database (IndexedDB through Dexie) and every function that reads or writes it.
 *
 * Screens never talk to IndexedDB directly; they call the functions here. That keeps all the
 * storage rules in one file, and in Phase 2 the cloud sync only has to hook in here.
 */
import Dexie, { type EntityTable } from "dexie";
import { supplementMicros } from "./lib/micros";
import type { Food, LogEntry, Meal, Nutrients, Profile, Recipe, Supplement, SupplementLog, WeightEntry } from "./lib/types";

/** The database with its 7 tables. */
class GramometerDatabase extends Dexie {
  profile!: EntityTable<Profile, "id">;
  entries!: EntityTable<LogEntry, "id">;
  foods!: EntityTable<Food, "id">;
  recipes!: EntityTable<Recipe, "id">;
  weights!: EntityTable<WeightEntry, "date">;
  supplements!: EntityTable<Supplement, "id">;
  supplementLogs!: EntityTable<SupplementLog, "id">;

  constructor() {
    super("gramometer");
    // "version 1" of the layout. The text lists the key first, then the indexed fields.
    // If we ever change this, we add version(2) below it, and Dexie upgrades old phones automatically.
    this.version(1).stores({
      profile: "id",
      entries: "id, date, refId, updatedAt",
      foods: "id, name, updatedAt",
      recipes: "id, name, updatedAt",
      weights: "date",
      supplements: "id, updatedAt",
      supplementLogs: "id, date, supplementId, updatedAt",
    });
  }
}

export const db = new GramometerDatabase();

/** A new random id, like "3f2b8c1e-...". Random ids never clash between phone and cloud. */
export function newId(): string {
  return crypto.randomUUID();
}

// ---------- profile ----------

/** Your profile, or undefined before the welcome steps are done. */
export async function getProfile(): Promise<Profile | undefined> {
  return db.profile.get("me");
}

/** Saves the profile and also writes today's weight into the weight log. */
export async function saveProfile(profile: Omit<Profile, "id" | "updatedAt">, today: string): Promise<void> {
  const now = Date.now();
  await db.transaction("rw", db.profile, db.weights, async () => {
    await db.profile.put({ ...profile, id: "me", updatedAt: now });
    await db.weights.put({ date: today, kg: profile.weightKg, updatedAt: now });
  });
}

/** Changes only some profile fields (your own targets), without touching the weight log. */
export async function updateProfile(changes: Partial<Omit<Profile, "id" | "updatedAt">>): Promise<void> {
  await db.profile.update("me", { ...changes, updatedAt: Date.now() });
}

// ---------- food log ----------

/** What the screens pass in to log something; the database adds id and timestamps. */
export type NewEntry = Omit<LogEntry, "id" | "createdAt" | "updatedAt">;

/** Logs one thing you ate. Returns the new entry's id. */
export async function addEntry(entry: NewEntry): Promise<string> {
  const now = Date.now();
  const id = newId();
  await db.entries.add({ ...entry, id, createdAt: now, updatedAt: now });
  return id;
}

/** Changes the amount or meal of a logged entry (with a fresh nutrient snapshot). */
export async function updateEntry(
  id: string,
  changes: Partial<Pick<LogEntry, "meal" | "amountLabel" | "unit" | "quantity" | "grams" | "servings" | "nutrients" | "date">>,
): Promise<void> {
  await db.entries.update(id, { ...changes, updatedAt: Date.now() });
}

/** Removes a logged entry. */
export async function deleteEntry(id: string): Promise<void> {
  await db.entries.delete(id);
}

/** Everything logged on one day, oldest first. */
export async function entriesForDay(date: string): Promise<LogEntry[]> {
  return db.entries.where("date").equals(date).sortBy("createdAt");
}

/** Everything logged between two days (both included). */
export async function entriesBetween(fromDate: string, toDate: string): Promise<LogEntry[]> {
  return db.entries.where("date").between(fromDate, toDate, true, true).toArray();
}

/** The ids you logged most recently (newest first, no repeats), for the "Recent" list. */
export async function recentRefIds(limit = 12): Promise<string[]> {
  const latest = await db.entries.orderBy("updatedAt").reverse().limit(200).toArray();
  const seen = new Set<string>();
  for (const e of latest) {
    seen.add(e.refId);
    if (seen.size >= limit) break;
  }
  return [...seen];
}

/** Copies every entry of one meal to another day (the "same as yesterday" button). */
export async function copyMeal(fromDate: string, meal: Meal, toDate: string): Promise<number> {
  const source = (await entriesForDay(fromDate)).filter((e) => e.meal === meal);
  for (const e of source) {
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = e;
    await addEntry({ ...rest, date: toDate });
  }
  return source.length;
}

// ---------- your foods and dishes ----------

/** Saves one of your own foods (new or edited). */
export async function saveCustomFood(food: Omit<Food, "updatedAt">): Promise<void> {
  await db.foods.put({ ...food, updatedAt: Date.now() });
}

/** Names of your dishes that use this food (it must not be deleted while they do). */
export async function dishesUsingFood(foodId: string): Promise<string[]> {
  const all = await db.recipes.toArray();
  return all.filter((r) => r.ingredients.some((i) => i.foodId === foodId)).map((r) => r.name);
}

/** Deletes one of your foods. Old log entries keep their snapshot, so past days do not change. */
export async function deleteCustomFood(id: string): Promise<void> {
  await db.foods.delete(id);
}

/** Saves one of your own dishes (new or edited). */
export async function saveCustomRecipe(recipe: Omit<Recipe, "updatedAt">): Promise<void> {
  await db.recipes.put({ ...recipe, updatedAt: Date.now() });
}

/** Deletes one of your dishes. */
export async function deleteCustomRecipe(id: string): Promise<void> {
  await db.recipes.delete(id);
}

// ---------- weight ----------

/** Logs a weight for a day (one per day; logging again replaces it) and updates the profile. */
export async function logWeight(date: string, kg: number): Promise<void> {
  const now = Date.now();
  await db.transaction("rw", db.profile, db.weights, async () => {
    await db.weights.put({ date, kg, updatedAt: now });
    const latest = await db.weights.orderBy("date").last();
    // Only the newest weight changes the targets (logging an old day must not)
    if (latest && latest.date === date) await db.profile.update("me", { weightKg: kg, updatedAt: now });
  });
}

/** Weights between two days, oldest first. */
export async function weightsBetween(fromDate: string, toDate: string): Promise<WeightEntry[]> {
  return db.weights.where("date").between(fromDate, toDate, true, true).toArray();
}

// ---------- supplements ----------

/** Saves one of your supplements (new or edited). */
export async function saveSupplement(s: Omit<Supplement, "updatedAt">): Promise<void> {
  await db.supplements.put({ ...s, updatedAt: Date.now() });
}

/** Deletes a supplement. Days you already took it keep their snapshot, so past days do not change. */
export async function deleteSupplement(id: string): Promise<void> {
  await db.supplements.delete(id);
}

/** Supplements taken on one day. */
export async function supplementLogsForDay(date: string): Promise<SupplementLog[]> {
  return db.supplementLogs.where("date").equals(date).toArray();
}

/** Supplements taken between two days (both included). */
export async function supplementLogsBetween(fromDate: string, toDate: string): Promise<SupplementLog[]> {
  return db.supplementLogs.where("date").between(fromDate, toDate, true, true).toArray();
}

/**
 * The tap on Today: "taken" logs your usual doses of the supplement for that day,
 * "not taken" removes it again. At most one row per supplement per day, so tapping twice never doubles.
 */
export async function setSupplementTaken(date: string, supplement: Supplement, taken: boolean): Promise<void> {
  await db.transaction("rw", db.supplementLogs, async () => {
    const existing = (await supplementLogsForDay(date)).filter((l) => l.supplementId === supplement.id);
    await db.supplementLogs.bulkDelete(existing.map((l) => l.id));
    if (!taken) return;
    const now = Date.now();
    await db.supplementLogs.add({
      id: newId(),
      date,
      supplementId: supplement.id,
      name: supplement.name,
      doses: supplement.usualDoses,
      micros: supplementMicros(supplement, supplement.usualDoses),
      createdAt: now,
      updatedAt: now,
    });
  });
}

// ---------- your data: export, import, delete ----------

/** Every table, for the jobs that touch all of them (import and delete all). */
function allTables() {
  return [db.profile, db.entries, db.foods, db.recipes, db.weights, db.supplements, db.supplementLogs];
}

/**
 * The backup file format. "app" and "version" let a future version read old files.
 */
export interface BackupFile {
  app: "gramometer";
  version: 1;
  exportedAt: string;
  profile: Profile | null;
  entries: LogEntry[];
  foods: Food[];
  recipes: Recipe[];
  weights: WeightEntry[];
  supplements: Supplement[];
  supplementLogs: SupplementLog[];
}

/** Everything in the database as one object (for the Export button). */
export async function exportAll(): Promise<BackupFile> {
  return {
    app: "gramometer",
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: (await getProfile()) ?? null,
    entries: await db.entries.toArray(),
    foods: await db.foods.toArray(),
    recipes: await db.recipes.toArray(),
    weights: await db.weights.toArray(),
    supplements: await db.supplements.toArray(),
    supplementLogs: await db.supplementLogs.toArray(),
  };
}

/** Checks that a nutrients object has the 5 main numbers (used to reject broken backup files). */
function looksLikeNutrients(n: unknown): n is Nutrients {
  const x = n as Record<string, unknown> | null;
  return !!x && ["kcal", "protein", "carbs", "fat", "fiber"].every((k) => typeof x[k] === "number");
}

/** Checks that a micros object has the 4 numbers (iron, calcium, B12, vitamin D). */
function looksLikeMicros(m: unknown): boolean {
  const x = m as Record<string, unknown> | null;
  return !!x && ["iron", "calcium", "b12", "vitD"].every((k) => typeof x[k] === "number");
}

/**
 * Reads a backup file back in. Rows with the same id are replaced, others are added,
 * so importing the same file twice does not create doubles.
 * Throws an Error with a plain message when the file is not a Gramometer backup.
 */
export async function importAll(data: unknown): Promise<{ entries: number; foods: number; recipes: number; supplements: number }> {
  const b = data as Partial<BackupFile> | null;
  if (!b || b.app !== "gramometer" || b.version !== 1) throw new Error("This file is not a Gramometer backup.");
  const entries = (b.entries ?? []).filter((e) => e && typeof e.id === "string" && looksLikeNutrients(e.nutrients));
  const foods = (b.foods ?? []).filter((f) => f && typeof f.id === "string" && looksLikeNutrients(f.per100g));
  const recipes = (b.recipes ?? []).filter((r) => r && typeof r.id === "string" && Array.isArray(r.ingredients));
  const weights = (b.weights ?? []).filter((w) => w && typeof w.date === "string" && typeof w.kg === "number");
  const supplements = (b.supplements ?? []).filter((s) => s && typeof s.id === "string" && looksLikeMicros(s.perDose));
  const supplementLogs = (b.supplementLogs ?? []).filter(
    (l) => l && typeof l.id === "string" && typeof l.date === "string" && looksLikeMicros(l.micros),
  );
  await db.transaction("rw", allTables(), async () => {
    if (b.profile) await db.profile.put({ ...b.profile, id: "me" });
    await db.entries.bulkPut(entries);
    await db.foods.bulkPut(foods);
    await db.recipes.bulkPut(recipes);
    await db.weights.bulkPut(weights);
    await db.supplements.bulkPut(supplements);
    await db.supplementLogs.bulkPut(supplementLogs);
  });
  return { entries: entries.length, foods: foods.length, recipes: recipes.length, supplements: supplements.length };
}

/** Deletes everything (Me > Your data > Delete all). Cannot be undone. */
export async function deleteAllData(): Promise<void> {
  await db.transaction("rw", allTables(), async () => {
    await Promise.all(allTables().map((t) => t.clear()));
  });
}

/**
 * Asks the browser to keep our data even when the phone is low on space.
 * Without this, a browser may clean up a site's storage. Returns true when granted.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}
