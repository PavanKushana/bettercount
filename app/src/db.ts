/**
 * db.ts - the on-phone database (IndexedDB through Dexie) and every function that reads or writes it.
 *
 * Screens never talk to IndexedDB directly; they call the functions here. That keeps all the
 * storage rules in one file, and in Phase 2 the cloud sync only has to hook in here.
 */
import Dexie, { type EntityTable } from "dexie";
import { supplementMicros } from "./lib/micros";
import type {
  Favourite,
  Food,
  FoodChanges,
  FoodEdit,
  LogEntry,
  Meal,
  Nutrients,
  Profile,
  Recipe,
  SavedMeal,
  Supplement,
  SupplementLog,
  WaistEntry,
  WaterEntry,
  WeightEntry,
} from "./lib/types";
import { todayKey } from "./lib/dates";
import { addWater } from "./lib/water";

/** The database with its 12 tables. */
class BetterCountDatabase extends Dexie {
  profile!: EntityTable<Profile, "id">;
  entries!: EntityTable<LogEntry, "id">;
  foods!: EntityTable<Food, "id">;
  recipes!: EntityTable<Recipe, "id">;
  weights!: EntityTable<WeightEntry, "date">;
  supplements!: EntityTable<Supplement, "id">;
  supplementLogs!: EntityTable<SupplementLog, "id">;
  water!: EntityTable<WaterEntry, "date">;
  waists!: EntityTable<WaistEntry, "date">;
  favourites!: EntityTable<Favourite, "refId">;
  foodEdits!: EntityTable<FoodEdit, "id">;
  savedMeals!: EntityTable<SavedMeal, "id">;

  constructor() {
    super("gramometer"); // the old app name on purpose: phones find their saved data by it (see lib/app.ts)
    // "version 1" of the layout. The text lists the key first, then the indexed fields.
    // Later versions only list what is new; Dexie upgrades older phones by itself and keeps their data.
    this.version(1).stores({
      profile: "id",
      entries: "id, date, refId, updatedAt",
      foods: "id, name, updatedAt",
      recipes: "id, name, updatedAt",
      weights: "date",
      supplements: "id, updatedAt",
      supplementLogs: "id, date, supplementId, updatedAt",
    });
    // version 2: drinks, waist and favourites
    this.version(2).stores({ water: "date", waists: "date", favourites: "refId, addedAt" });
    // version 3: your changes to built-in foods
    this.version(3).stores({ foodEdits: "id" });
    // version 4: saved meals
    this.version(4).stores({ savedMeals: "id, updatedAt" });
  }
}

export const db = new BetterCountDatabase();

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

/**
 * Logs one thing you ate. Returns the new entry's id.
 * Food put on a day after today is planned food: nobody can have eaten it yet, so it waits for "Ate it".
 */
export async function addEntry(entry: NewEntry): Promise<string> {
  const now = Date.now();
  const id = newId();
  const planned = entry.planned ?? (entry.date > todayKey() ? true : undefined);
  const { planned: _p, ...rest } = entry;
  await db.entries.add({ ...rest, ...(planned && { planned }), id, createdAt: now, updatedAt: now });
  return id;
}

/** Changes the amount or meal of a logged entry (with a fresh nutrient snapshot). */
export async function updateEntry(
  id: string,
  changes: Partial<Pick<LogEntry, "meal" | "amountLabel" | "unit" | "quantity" | "grams" | "ml" | "servings" | "nutrients" | "date" | "name">>,
): Promise<void> {
  await db.entries.update(id, { ...changes, updatedAt: Date.now() });
}

/** Removes a logged entry. */
export async function deleteEntry(id: string): Promise<void> {
  await db.entries.delete(id);
}

/** Everything on one day, eaten and planned, oldest first. */
async function allEntriesForDay(date: string): Promise<LogEntry[]> {
  return db.entries.where("date").equals(date).sortBy("createdAt");
}

/** Everything eaten on one day, oldest first. Planned food is left out: it is not eaten yet. */
export async function entriesForDay(date: string): Promise<LogEntry[]> {
  return (await allEntriesForDay(date)).filter((e) => !e.planned);
}

/** The food planned for a day and not ticked yet, oldest first. */
export async function plannedForDay(date: string): Promise<LogEntry[]> {
  return (await allEntriesForDay(date)).filter((e) => e.planned);
}

/** Everything eaten between two days (both included). */
export async function entriesBetween(fromDate: string, toDate: string): Promise<LogEntry[]> {
  return (await db.entries.where("date").between(fromDate, toDate, true, true).toArray()).filter((e) => !e.planned);
}

/** Everything planned between two days (both included). */
export async function plannedBetween(fromDate: string, toDate: string): Promise<LogEntry[]> {
  return (await db.entries.where("date").between(fromDate, toDate, true, true).toArray()).filter((e) => e.planned);
}

/** "Ate it": planned food becomes eaten food, in the order of the ticks (that is the order the body fills). */
export async function confirmPlanned(ids: string[]): Promise<void> {
  const now = Date.now();
  await db.transaction("rw", db.entries, async () => {
    for (const [i, id] of ids.entries()) await db.entries.update(id, { planned: undefined, createdAt: now + i, updatedAt: now + i });
  });
}

/** Undo of "Ate it": the food is planned again. */
export async function unconfirmPlanned(ids: string[]): Promise<void> {
  await db.transaction("rw", db.entries, async () => {
    for (const id of ids) await db.entries.update(id, { planned: true, updatedAt: Date.now() });
  });
}

/** Puts copies of some entries on other days, as planned food. Returns the ids of the copies (for Undo). */
export async function planCopies(entries: readonly LogEntry[], toDates: readonly string[]): Promise<string[]> {
  const now = Date.now();
  const copies: LogEntry[] = [];
  for (const date of toDates) {
    for (const e of entries) {
      const { id: _id, createdAt: _c, updatedAt: _u, planned: _p, ...rest } = e;
      copies.push({ ...rest, date, planned: true, id: newId(), createdAt: now + copies.length, updatedAt: now });
    }
  }
  await db.entries.bulkAdd(copies);
  return copies.map((c) => c.id);
}

/** Removes several entries at once (Undo of a copy). */
export async function deleteEntries(ids: readonly string[]): Promise<void> {
  await db.entries.bulkDelete([...ids]);
}

/** Puts removed entries back exactly as they were (Undo of a skip). */
export async function restoreEntries(entries: readonly LogEntry[]): Promise<void> {
  await db.entries.bulkPut([...entries]);
}

/** The ids you logged most recently (newest first, no repeats), for the "Recent" list. */
export async function recentRefIds(limit = 12): Promise<string[]> {
  const latest = await db.entries.orderBy("updatedAt").reverse().limit(200).toArray();
  const seen = new Set<string>();
  for (const e of latest) {
    if (e.planned) continue; // only what was really eaten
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

// ---------- clear in one go ----------

/** What to clear: one meal of a day, a whole day, or every day. */
export type ClearScope = { kind: "meal"; date: string; meal: Meal } | { kind: "day"; date: string } | { kind: "all" };

/** Everything a clear removed, so Undo can put it back exactly. */
export interface ClearedLogs {
  entries: LogEntry[];
  water: WaterEntry[];
  supplementLogs: SupplementLog[];
}

/** The rows a scope covers. A meal is only its food; a day also has its drinks and supplement ticks. */
async function logsInScope(scope: ClearScope): Promise<ClearedLogs> {
  if (scope.kind === "all") {
    return {
      entries: await db.entries.toArray(),
      water: await db.water.toArray(),
      supplementLogs: await db.supplementLogs.toArray(),
    };
  }
  const entries = await allEntriesForDay(scope.date); // planned food of the day goes too
  if (scope.kind === "meal") return { entries: entries.filter((e) => e.meal === scope.meal), water: [], supplementLogs: [] };
  return {
    entries,
    water: await db.water.where("date").equals(scope.date).toArray(),
    supplementLogs: await supplementLogsForDay(scope.date),
  };
}

/** Removes what you logged in a scope. Profile, weights, waist, favourites and your own foods stay. */
export async function clearLogs(scope: ClearScope): Promise<ClearedLogs> {
  return db.transaction("rw", db.entries, db.water, db.supplementLogs, async () => {
    const found = await logsInScope(scope);
    await db.entries.bulkDelete(found.entries.map((e) => e.id));
    await db.water.bulkDelete(found.water.map((w) => w.date));
    await db.supplementLogs.bulkDelete(found.supplementLogs.map((l) => l.id));
    return found;
  });
}

/**
 * Undo for clearLogs. Anything logged between the clear and the Undo is kept: new drinks are added up,
 * and a supplement ticked again in between is not counted twice.
 */
export async function restoreLogs(cleared: ClearedLogs): Promise<void> {
  await db.transaction("rw", db.entries, db.water, db.supplementLogs, async () => {
    await db.entries.bulkPut(cleared.entries);
    for (const w of cleared.water) {
      const since = (await db.water.get(w.date))?.ml ?? 0;
      await db.water.put({ ...w, ml: addWater(w.ml, since) });
    }
    for (const l of cleared.supplementLogs) {
      const again = (await supplementLogsForDay(l.date)).some((x) => x.supplementId === l.supplementId);
      if (!again) await db.supplementLogs.put(l);
    }
  });
}

// ---------- drinks ----------

/** How much you drank on a day, in ml (0 when nothing is logged). */
export async function waterForDay(date: string): Promise<number> {
  return (await db.water.get(date))?.ml ?? 0;
}

/** Adds (or with a minus takes away) drinks. Reads and writes in one step, so quick taps all count. */
export async function changeWater(date: string, changeMl: number): Promise<void> {
  await db.transaction("rw", db.water, async () => {
    const ml = addWater(await waterForDay(date), changeMl);
    if (ml === 0) await db.water.delete(date);
    else await db.water.put({ date, ml, updatedAt: Date.now() });
  });
}

// ---------- waist ----------

/** Saves the waist for a day (one per day; saving again replaces it). */
export async function logWaist(date: string, cm: number): Promise<void> {
  await db.waists.put({ date, cm, updatedAt: Date.now() });
}

// ---------- favourites ----------

/** Starred ids, newest star first. */
export async function favouriteIds(): Promise<string[]> {
  return (await db.favourites.orderBy("addedAt").reverse().toArray()).map((f) => f.refId);
}

/** Stars or un-stars a food or dish. */
export async function setFavourite(refId: string, on: boolean): Promise<void> {
  if (on) await db.favourites.put({ refId, addedAt: Date.now() });
  else await db.favourites.delete(refId);
}

// ---------- your foods and dishes ----------

/** Saves one of your own foods (new or edited). */
export async function saveCustomFood(food: Omit<Food, "updatedAt">): Promise<void> {
  await db.foods.put({ ...food, updatedAt: Date.now() });
}

/** Saves your change to a built-in food (only the changed fields). The original stays in the app. */
export async function saveFoodEdit(id: string, changes: FoodChanges): Promise<void> {
  await db.foodEdits.put({ id, changes, updatedAt: Date.now() });
}

/** Reset: the built-in food is as shipped again. Returns the removed change, so Undo can put it back. */
export async function resetFood(id: string): Promise<FoodEdit | undefined> {
  return db.transaction("rw", db.foodEdits, async () => {
    const edit = await db.foodEdits.get(id);
    await db.foodEdits.delete(id);
    return edit;
  });
}

/** Undo of a reset. */
export async function restoreFoodEdit(edit: FoodEdit): Promise<void> {
  await db.foodEdits.put(edit);
}

/** Names of your dishes that use this food (it must not be deleted while they do). */
export async function dishesUsingFood(foodId: string): Promise<string[]> {
  const all = await db.recipes.toArray();
  return all.filter((r) => r.ingredients.some((i) => i.foodId === foodId)).map((r) => r.name);
}

/** Deletes one of your foods. Old log entries keep their snapshot, so past days do not change. */
export async function deleteCustomFood(id: string): Promise<void> {
  await db.transaction("rw", db.foods, db.favourites, async () => {
    await db.foods.delete(id);
    await db.favourites.delete(id);
  });
}

/** Saves one of your own dishes (new or edited). */
export async function saveCustomRecipe(recipe: Omit<Recipe, "updatedAt">): Promise<void> {
  await db.recipes.put({ ...recipe, updatedAt: Date.now() });
}

/** Deletes one of your dishes. */
export async function deleteCustomRecipe(id: string): Promise<void> {
  await db.transaction("rw", db.recipes, db.favourites, async () => {
    await db.recipes.delete(id);
    await db.favourites.delete(id);
  });
}

// ---------- saved meals ----------

/** Saves a meal you want to log again (new, or put back by Undo). */
export async function saveMeal(meal: Omit<SavedMeal, "updatedAt">): Promise<void> {
  await db.savedMeals.put({ ...meal, updatedAt: Date.now() });
}

/** Deletes a saved meal. Days that were logged with it stay as they are. */
export async function deleteSavedMeal(id: string): Promise<void> {
  await db.savedMeals.delete(id);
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
  return [
    db.profile,
    db.entries,
    db.foods,
    db.recipes,
    db.weights,
    db.supplements,
    db.supplementLogs,
    db.water,
    db.waists,
    db.favourites,
    db.foodEdits,
    db.savedMeals,
  ];
}

/**
 * The backup file format. "app" and "version" let a future version read old files.
 * "app" stays "gramometer" (the old name), so backups made before and after the rename both load.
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
  // added later, so older backup files do not have them
  water?: WaterEntry[];
  waists?: WaistEntry[];
  favourites?: Favourite[];
  foodEdits?: FoodEdit[];
  savedMeals?: SavedMeal[];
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
    water: await db.water.toArray(),
    waists: await db.waists.toArray(),
    favourites: await db.favourites.toArray(),
    foodEdits: await db.foodEdits.toArray(),
    savedMeals: await db.savedMeals.toArray(),
  };
}

/** Checks that a nutrients object has the main numbers (used to reject broken backup files). Fibre may be null = not known. */
function looksLikeNutrients(n: unknown): n is Nutrients {
  const x = n as Record<string, unknown> | null;
  return !!x && ["kcal", "protein", "carbs", "fat"].every((k) => typeof x[k] === "number") && (typeof x.fiber === "number" || x.fiber === null);
}

/** Checks a saved change to a built-in food: only numbers (or null) in its nutrients, and real lists. */
function looksLikeFoodEdit(e: FoodEdit | null): e is FoodEdit {
  if (!e || typeof e.id !== "string" || !e.changes || typeof e.changes !== "object") return false;
  const { per100g, portions, aliases } = e.changes;
  const numbersOk = Object.values(per100g ?? {}).every((v) => v === null || typeof v === "number");
  const mainOk = ["kcal", "protein", "carbs", "fat"].every((k) => per100g?.[k as "kcal"] !== null);
  return numbersOk && mainOk && (portions === undefined || Array.isArray(portions)) && (aliases === undefined || Array.isArray(aliases));
}

/** Checks that a micros object has the 4 numbers (iron, calcium, B12, vitamin D). */
function looksLikeMicros(m: unknown): boolean {
  const x = m as Record<string, unknown> | null;
  return !!x && ["iron", "calcium", "b12", "vitD"].every((k) => typeof x[k] === "number");
}

/**
 * Reads a backup file back in. Rows with the same id are replaced, others are added,
 * so importing the same file twice does not create doubles.
 * Throws an Error with a plain message when the file is not a backup of this app.
 */
export async function importAll(data: unknown): Promise<{ entries: number; foods: number; recipes: number; supplements: number }> {
  const b = data as Partial<BackupFile> | null;
  if (!b || b.app !== "gramometer" || b.version !== 1) throw new Error("This file is not a BetterCount backup.");
  const entries = (b.entries ?? []).filter((e) => e && typeof e.id === "string" && looksLikeNutrients(e.nutrients));
  const foods = (b.foods ?? []).filter((f) => f && typeof f.id === "string" && looksLikeNutrients(f.per100g));
  const recipes = (b.recipes ?? []).filter((r) => r && typeof r.id === "string" && Array.isArray(r.ingredients));
  const weights = (b.weights ?? []).filter((w) => w && typeof w.date === "string" && typeof w.kg === "number");
  const supplements = (b.supplements ?? []).filter((s) => s && typeof s.id === "string" && looksLikeMicros(s.perDose));
  const supplementLogs = (b.supplementLogs ?? []).filter(
    (l) => l && typeof l.id === "string" && typeof l.date === "string" && looksLikeMicros(l.micros),
  );
  const water = (b.water ?? []).filter((w) => w && typeof w.date === "string" && typeof w.ml === "number");
  const waists = (b.waists ?? []).filter((w) => w && typeof w.date === "string" && typeof w.cm === "number");
  const favourites = (b.favourites ?? []).filter((f) => f && typeof f.refId === "string" && typeof f.addedAt === "number");
  const foodEdits = (b.foodEdits ?? []).filter(looksLikeFoodEdit);
  const savedMeals = (b.savedMeals ?? []).filter((m) => m && typeof m.id === "string" && typeof m.name === "string" && Array.isArray(m.items));
  await db.transaction("rw", allTables(), async () => {
    if (b.profile) await db.profile.put({ ...b.profile, id: "me" });
    await db.entries.bulkPut(entries);
    await db.foods.bulkPut(foods);
    await db.recipes.bulkPut(recipes);
    await db.weights.bulkPut(weights);
    await db.supplements.bulkPut(supplements);
    await db.supplementLogs.bulkPut(supplementLogs);
    await db.water.bulkPut(water);
    await db.waists.bulkPut(waists);
    await db.favourites.bulkPut(favourites);
    await db.foodEdits.bulkPut(foodEdits);
    await db.savedMeals.bulkPut(savedMeals);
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
