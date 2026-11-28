/**
 * db.test.ts - checks the database functions against a pretend IndexedDB (fake-indexeddb).
 * Run with: npm test
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  addEntry,
  copyMeal,
  db,
  deleteAllData,
  entriesBetween,
  entriesForDay,
  exportAll,
  getProfile,
  importAll,
  logWeight,
  recentRefIds,
  saveProfile,
  deleteSupplement,
  saveSupplement,
  setSupplementTaken,
  supplementLogsBetween,
  supplementLogsForDay,
  type NewEntry,
} from "./db";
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

  it("refuses a file that is not a Gramometer backup", async () => {
    await expect(importAll({ hello: "world" })).rejects.toThrow("not a Gramometer backup");
    await expect(importAll({ app: "gramometer", version: 99 })).rejects.toThrow("not a Gramometer backup");
  });
});
