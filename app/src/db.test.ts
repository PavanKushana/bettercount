/**
 * db.test.ts - checks the database functions against a pretend IndexedDB (fake-indexeddb).
 * Run with: npm test
 */
import Dexie from "dexie";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addEntry,
  changeWater,
  clearLogs,
  confirmPlanned,
  copyMeal,
  db,
  deleteEntries,
  deleteAllData,
  deleteSavedMeal,
  saveMeal,
  deleteCustomFood,
  entriesBetween,
  entriesForDay,
  exportAll,
  favouriteIds,
  getProfile,
  importAll,
  logWaist,
  logWeight,
  planCopies,
  plannedBetween,
  plannedForDay,
  recentRefIds,
  restoreEntries,
  resetFood,
  restoreFoodEdit,
  restoreLogs,
  saveCustomFood,
  saveFoodEdit,
  saveProfile,
  deleteSupplement,
  saveSupplement,
  setFavourite,
  setSupplementTaken,
  supplementLogsBetween,
  supplementLogsForDay,
  unconfirmPlanned,
  waterForDay,
  type NewEntry,
} from "./db";
import { addDays, todayKey } from "./lib/dates";
import { NO_OVERRIDES } from "./lib/types";

const nutrients = { kcal: 100, protein: 5, carbs: 10, fat: 3, fiber: 2, sugar: 1, satFat: 0.5, salt: 0.1 };

/** A logged item on a day, with only the fields a test cares about changed. */
function entry(date: string, overrides: Partial<NewEntry> = {}): NewEntry {
  return {
    date, meal: "lunch", kind: "food", refId: "usda-168878", name: "Rice", amountLabel: "150 g",
    grams: 150, nutrients, ...overrides,
  };
}

const profile = {
  sex: "male" as const, birthYear: 1999, heightCm: 175, weightKg: 78, activity: "light" as const,
  goal: "lose" as const, rateKgPerWeek: 0.5, heightUnit: "cm" as const, weightUnit: "kg" as const,
  targets: NO_OVERRIDES, acceptedNoticeAt: 1,
};

beforeEach(async () => {
  await deleteAllData();
});

describe("database", () => {
  it("logs entries per local day and finds them again", async () => {
    await addEntry(entry("2026-11-24"));
    await addEntry(entry("2026-11-25", { meal: "breakfast" }));
    await addEntry(entry("2026-11-25"));
    expect(await entriesForDay("2026-11-25")).toHaveLength(2);
    expect(await entriesBetween("2026-11-23", "2026-11-29")).toHaveLength(3);
  });

  it("copies a meal to another day with new ids", async () => {
    await addEntry(entry("2026-11-24", { meal: "breakfast" }));
    await addEntry(entry("2026-11-24", { meal: "breakfast", refId: "r-idli" }));
    await addEntry(entry("2026-11-24", { meal: "dinner" }));
    const copied = await copyMeal("2026-11-24", "breakfast", "2026-11-25");
    expect(copied).toBe(2);
    const today = await entriesForDay("2026-11-25");
    expect(today.map((e) => e.meal)).toEqual(["breakfast", "breakfast"]);
    const yesterday = await entriesForDay("2026-11-24");
    expect(today.some((e) => yesterday.some((y) => y.id === e.id))).toBe(false);
  });

  it("lists recent foods without repeats", async () => {
    await addEntry(entry("2026-11-24", { refId: "a" }));
    await addEntry(entry("2026-11-24", { refId: "b" }));
    await addEntry(entry("2026-11-25", { refId: "a" }));
    const recent = await recentRefIds();
    expect(recent.sort()).toEqual(["a", "b"]);
  });

  it("saving the profile also logs the weight; only the newest weight updates the profile", async () => {
    await saveProfile(profile, "2026-11-25");
    expect((await getProfile())?.weightKg).toBe(78);
    await logWeight("2026-11-20", 79); // an older day: profile keeps 78
    expect((await getProfile())?.weightKg).toBe(78);
    await logWeight("2026-11-26", 77.5); // newest day: profile follows
    expect((await getProfile())?.weightKg).toBe(77.5);
    expect(await db.weights.count()).toBe(3);
  });

  it("export then import gives back the same data, and importing twice adds no doubles", async () => {
    await saveProfile(profile, "2026-11-25");
    await addEntry(entry("2026-11-25"));
    const backup = await exportAll();
    await deleteAllData();
    expect(await getProfile()).toBeUndefined();
    await importAll(JSON.parse(JSON.stringify(backup)));
    await importAll(JSON.parse(JSON.stringify(backup)));
    expect(await db.entries.count()).toBe(1);
    expect((await getProfile())?.heightCm).toBe(175);
  });

  it("taking a supplement logs it once per day; tapping again removes it", async () => {
    const vitD = {
      id: "sup-1", name: "Vitamin D3", doseLabel: "1 tablet", usualDoses: 2,
      perDose: { iron: 0, calcium: 0, b12: 0, vitD: 25 },
    };
    await saveSupplement(vitD);
    const saved = (await db.supplements.get("sup-1"))!;
    await setSupplementTaken("2026-11-27", saved, true);
    await setSupplementTaken("2026-11-27", saved, true); // a double tap must not count it twice
    const logs = await supplementLogsForDay("2026-11-27");
    expect(logs).toHaveLength(1);
    expect(logs[0].micros.vitD).toBe(50); // 2 doses x 25 µg
    await setSupplementTaken("2026-11-27", saved, false);
    expect(await supplementLogsForDay("2026-11-27")).toHaveLength(0);
  });

  it("deleting a supplement keeps the days you took it", async () => {
    const b12 = { id: "sup-2", name: "B12", doseLabel: "1 drop", usualDoses: 1, updatedAt: 1, perDose: { iron: 0, calcium: 0, b12: 50, vitD: 0 } };
    await saveSupplement(b12);
    await setSupplementTaken("2026-11-26", b12, true);
    await deleteSupplement("sup-2");
    expect(await supplementLogsBetween("2026-11-23", "2026-11-29")).toHaveLength(1);
  });

  it("supplements are in the backup, and a backup without them still imports", async () => {
    const s = { id: "sup-3", name: "Iron", doseLabel: "1 capsule", usualDoses: 1, updatedAt: 1, perDose: { iron: 14, calcium: 0, b12: 0, vitD: 0 } };
    await saveSupplement(s);
    await setSupplementTaken("2026-11-27", s, true);
    const backup = await exportAll();
    expect(backup.version).toBe(1);
    await deleteAllData();
    expect(await db.supplements.count()).toBe(0);
    const result = await importAll(JSON.parse(JSON.stringify(backup)));
    expect(result.supplements).toBe(1);
    expect(await db.supplementLogs.count()).toBe(1);

    const noSupplements = { app: "gramometer", version: 1, exportedAt: "", profile: null, entries: [], foods: [], recipes: [], weights: [] };
    await expect(importAll(noSupplements)).resolves.toMatchObject({ supplements: 0 });
  });

  it("refuses a file that is not a BetterCount backup", async () => {
    await expect(importAll({ hello: "world" })).rejects.toThrow("not a BetterCount backup");
    await expect(importAll({ app: "gramometer", version: 99 })).rejects.toThrow("not a BetterCount backup");
  });
});

describe("planned food", () => {
  const today = todayKey();
  const tomorrow = addDays(today, 1);

  it("food on a day still to come is planned: it counts nowhere until it is ticked", async () => {
    await addEntry(entry(tomorrow, { name: "Planned rice" }));
    await addEntry(entry(today, { name: "Eaten rice" }));
    expect(await entriesForDay(tomorrow)).toEqual([]);
    expect((await plannedForDay(tomorrow)).map((e) => e.name)).toEqual(["Planned rice"]);
    expect((await entriesBetween(today, tomorrow)).map((e) => e.name)).toEqual(["Eaten rice"]);
    expect((await plannedBetween(today, tomorrow)).map((e) => e.name)).toEqual(["Planned rice"]);
  });

  it("today only plans what is asked to be planned", async () => {
    await addEntry(entry(today, { name: "Plan", planned: true }));
    await addEntry(entry(today, { name: "Eat" }));
    expect((await entriesForDay(today)).map((e) => e.name)).toEqual(["Eat"]);
    expect((await plannedForDay(today)).map((e) => e.name)).toEqual(["Plan"]);
  });

  it("'Ate it' makes it eaten food in the order of the ticks, and Undo plans it again", async () => {
    const a = await addEntry(entry(today, { name: "A", planned: true }));
    const b = await addEntry(entry(today, { name: "B", planned: true }));
    await confirmPlanned([b, a]);
    expect((await entriesForDay(today)).map((e) => e.name)).toEqual(["B", "A"]);
    expect(await plannedForDay(today)).toEqual([]);
    await unconfirmPlanned([a]);
    expect((await plannedForDay(today)).map((e) => e.name)).toEqual(["A"]);
  });

  it("copies a day to other days as planned food, with new ids, and Undo removes the copies", async () => {
    await addEntry(entry(today, { name: "Oats", meal: "breakfast" }));
    const source = await entriesForDay(today);
    const days = [addDays(today, 1), addDays(today, 2)];
    const ids = await planCopies(source, days);
    expect(ids).toHaveLength(2);
    for (const d of days) {
      const list = await plannedForDay(d);
      expect(list.map((e) => [e.name, e.meal, e.planned])).toEqual([["Oats", "breakfast", true]]);
      expect(list[0].id).not.toBe(source[0].id);
    }
    await deleteEntries(ids);
    expect(await plannedBetween(today, addDays(today, 2))).toEqual([]);
  });

  it("is not 'recent', is cleared with its day, and a skip can be undone exactly", async () => {
    await addEntry(entry(tomorrow, { refId: "planned-only" }));
    expect(await recentRefIds()).not.toContain("planned-only");
    const [p] = await plannedForDay(tomorrow);
    await db.entries.delete(p.id);
    await restoreEntries([p]);
    expect(await plannedForDay(tomorrow)).toEqual([p]);
    await clearLogs({ kind: "day", date: tomorrow });
    expect(await plannedForDay(tomorrow)).toEqual([]);
  });
});

describe("clear in one go", () => {
  const iron = {
    id: "sup-9", name: "Iron", doseLabel: "1 capsule", usualDoses: 1, updatedAt: 1,
    perDose: { iron: 14, calcium: 0, b12: 0, vitD: 0 },
  };

  /** Two days with food, drinks and a supplement, plus things a clear must never touch. */
  async function twoDays() {
    await saveProfile(profile, "2026-11-25");
    await addEntry(entry("2026-11-24"));
    await addEntry(entry("2026-11-25", { meal: "breakfast" }));
    await addEntry(entry("2026-11-25", { meal: "dinner" }));
    await changeWater("2026-11-24", 250);
    await changeWater("2026-11-25", 500);
    await setSupplementTaken("2026-11-25", iron, true);
    await setFavourite("r-idli", true);
    await logWaist("2026-11-25", 85);
  }

  it("clears one meal and nothing else", async () => {
    await twoDays();
    await clearLogs({ kind: "meal", date: "2026-11-25", meal: "breakfast" });
    expect((await entriesForDay("2026-11-25")).map((e) => e.meal)).toEqual(["dinner"]);
    expect(await waterForDay("2026-11-25")).toBe(500);
    expect(await supplementLogsForDay("2026-11-25")).toHaveLength(1);
  });

  it("clears one day, keeps the other day, and Undo brings back the very same rows", async () => {
    await twoDays();
    const before = await exportAll();
    const cleared = await clearLogs({ kind: "day", date: "2026-11-25" });
    expect(await entriesForDay("2026-11-25")).toHaveLength(0);
    expect(await waterForDay("2026-11-25")).toBe(0);
    expect(await supplementLogsForDay("2026-11-25")).toHaveLength(0);
    expect(await entriesForDay("2026-11-24")).toHaveLength(1);
    expect(await waterForDay("2026-11-24")).toBe(250);
    await restoreLogs(cleared);
    expect({ ...(await exportAll()), exportedAt: "" }).toEqual({ ...before, exportedAt: "" });
  });

  it("clears all days but keeps profile, weight, waist and favourites", async () => {
    await twoDays();
    await clearLogs({ kind: "all" });
    const after = await exportAll();
    expect([after.entries, after.water, after.supplementLogs]).toEqual([[], [], []]);
    expect(after.profile?.heightCm).toBe(175);
    expect(after.weights).toHaveLength(1);
    expect(after.waists).toHaveLength(1);
    expect(after.favourites).toHaveLength(1);
  });

  it("Undo keeps what was logged after the clear", async () => {
    await twoDays();
    const cleared = await clearLogs({ kind: "day", date: "2026-11-25" });
    await changeWater("2026-11-25", 250);
    await setSupplementTaken("2026-11-25", iron, true);
    await addEntry(entry("2026-11-25", { meal: "snack" }));
    await restoreLogs(cleared);
    expect(await waterForDay("2026-11-25")).toBe(750);
    expect(await supplementLogsForDay("2026-11-25")).toHaveLength(1);
    expect(await entriesForDay("2026-11-25")).toHaveLength(3);
  });
});

describe("drinks, waist and favourites", () => {
  it("counts quick taps, and a day back at 0 leaves no row", async () => {
    await Promise.all([1, 2, 3, 4].map(() => changeWater("2026-11-25", 250)));
    expect(await waterForDay("2026-11-25")).toBe(1000);
    await changeWater("2026-11-25", -2000);
    expect(await db.water.count()).toBe(0);
  });

  it("lists the newest star first, and deleting your own food removes its star", async () => {
    await db.favourites.bulkPut([{ refId: "a", addedAt: 1 }, { refId: "my-1", addedAt: 2 }]);
    expect(await favouriteIds()).toEqual(["my-1", "a"]);
    await deleteCustomFood("my-1");
    expect(await favouriteIds()).toEqual(["a"]);
  });

  it("they are in the backup, and a backup from before them still imports", async () => {
    await changeWater("2026-11-25", 750);
    await logWaist("2026-11-25", 84);
    await setFavourite("r-idli", true);
    const backup = JSON.parse(JSON.stringify(await exportAll()));
    await deleteAllData();
    expect(await waterForDay("2026-11-25")).toBe(0);
    await importAll(backup);
    expect(await waterForDay("2026-11-25")).toBe(750);
    expect((await db.waists.get("2026-11-25"))?.cm).toBe(84);
    expect(await favouriteIds()).toEqual(["r-idli"]);
    for (const key of ["water", "waists", "favourites"]) delete backup[key];
    await expect(importAll(backup)).resolves.toMatchObject({ entries: 0 });
  });

  it("a phone with the first database version keeps its data after the update", async () => {
    db.close();
    await Dexie.delete("gramometer");
    const old = new Dexie("gramometer");
    old.version(1).stores({
      profile: "id", entries: "id, date, refId, updatedAt", foods: "id, name, updatedAt", recipes: "id, name, updatedAt",
      weights: "date", supplements: "id, updatedAt", supplementLogs: "id, date, supplementId, updatedAt",
    });
    await old.table("weights").put({ date: "2026-11-20", kg: 78, updatedAt: 1 });
    old.close();
    await db.open();
    expect((await db.weights.get("2026-11-20"))?.kg).toBe(78);
    expect(await db.water.count()).toBe(0);
    expect(await db.foodEdits.count()).toBe(0);
  });
});

describe("changes to built-in foods", () => {
  const changes = { per100g: { fat: 3.5 }, brand: "" };

  it("can be saved, reset and brought back with Undo", async () => {
    await saveFoodEdit("usda-171265", changes);
    expect((await db.foodEdits.get("usda-171265"))?.changes).toEqual(changes);
    const removed = await resetFood("usda-171265");
    expect(await db.foodEdits.count()).toBe(0);
    await restoreFoodEdit(removed!);
    expect((await db.foodEdits.get("usda-171265"))?.changes).toEqual(changes);
    expect(await resetFood("usda-1")).toBeUndefined(); // nothing to reset
  });

  it("do not touch days that are already logged", async () => {
    await addEntry(entry("2026-11-29", { refId: "usda-171265" }));
    await saveFoodEdit("usda-171265", { per100g: { kcal: 999 } });
    expect((await entriesForDay("2026-11-29"))[0].nutrients).toEqual(nutrients);
  });

  it("are in the backup; broken ones and old backups do not break the import", async () => {
    await saveFoodEdit("usda-171265", changes);
    const backup = JSON.parse(JSON.stringify(await exportAll()));
    await deleteAllData();
    expect(await db.foodEdits.count()).toBe(0);
    backup.foodEdits.push({ id: "usda-1", changes: { per100g: { kcal: "many" } }, updatedAt: 1 }, { id: "usda-2" }, null);
    await importAll(backup);
    expect((await db.foodEdits.toArray()).map((e) => e.id)).toEqual(["usda-171265"]);
    delete backup.foodEdits;
    await expect(importAll(backup)).resolves.toMatchObject({ entries: 0 });
  });

  it("a food without a fibre number survives a backup", async () => {
    await saveCustomFood({
      id: "my-9", name: "Cola", category: "drinks", aliases: [], source: { type: "custom" }, base: "ml",
      per100g: { ...nutrients, fiber: null }, portions: [],
    });
    const backup = JSON.parse(JSON.stringify(await exportAll()));
    await deleteAllData();
    await importAll(backup);
    expect(await db.foods.get("my-9")).toMatchObject({ base: "ml", per100g: { fiber: null } });
  });

  it("a phone with the second database version keeps its data after the update", async () => {
    db.close();
    await Dexie.delete("gramometer");
    const old = new Dexie("gramometer");
    old.version(1).stores({
      profile: "id", entries: "id, date, refId, updatedAt", foods: "id, name, updatedAt", recipes: "id, name, updatedAt",
      weights: "date", supplements: "id, updatedAt", supplementLogs: "id, date, supplementId, updatedAt",
    });
    old.version(2).stores({ water: "date", waists: "date", favourites: "refId, addedAt" });
    await old.table("favourites").put({ refId: "r-idli", addedAt: 1 });
    await old.table("entries").put({ ...entry("2026-11-20"), id: "e1", createdAt: 1, updatedAt: 1 });
    old.close();
    await db.open();
    expect(await favouriteIds()).toEqual(["r-idli"]);
    expect((await entriesForDay("2026-11-20"))[0].nutrients).toEqual(nutrients);
    expect(await db.foodEdits.count()).toBe(0);
  });
});

describe("saved meals", () => {
  const meal = { id: "meal-1", name: "Porridge", items: [{ refId: "usda-173904", unit: "1 serving (40 g)", quantity: 1, base: 40 }] };

  it("can be saved, deleted, and are in the backup; broken ones are skipped", async () => {
    await saveMeal(meal);
    const backup = JSON.parse(JSON.stringify(await exportAll()));
    await deleteSavedMeal("meal-1");
    expect(await db.savedMeals.count()).toBe(0);
    backup.savedMeals.push({ id: "meal-2" }, null);
    await importAll(backup);
    expect((await db.savedMeals.toArray()).map((m) => m.name)).toEqual(["Porridge"]);
    delete backup.savedMeals;
    await expect(importAll(backup)).resolves.toMatchObject({ entries: 0 });
  });

  it("a phone with the third database version keeps its data after the update", async () => {
    db.close();
    await Dexie.delete("gramometer");
    const old = new Dexie("gramometer");
    old.version(1).stores({
      profile: "id", entries: "id, date, refId, updatedAt", foods: "id, name, updatedAt", recipes: "id, name, updatedAt",
      weights: "date", supplements: "id, updatedAt", supplementLogs: "id, date, supplementId, updatedAt",
    });
    old.version(2).stores({ water: "date", waists: "date", favourites: "refId, addedAt" });
    old.version(3).stores({ foodEdits: "id" });
    await old.table("foodEdits").put({ id: "usda-171265", changes: { per100g: { fat: 3.5 } }, updatedAt: 1 });
    old.close();
    await db.open();
    expect(await db.foodEdits.count()).toBe(1);
    expect(await db.savedMeals.count()).toBe(0);
  });
});
