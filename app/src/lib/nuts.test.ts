/**
 * nuts.test.ts - checks the nuts and seeds: spoons, pieces, what is drawn, the ranking, and the safety notes.
 * Run with: npm test
 */
import { describe, expect, it } from "vitest";
import { ART_NAMES, artParts, nutLayers, nutSvgFile } from "../pictures/nutDrawings";
import { amountInBase, amountNutrients } from "./amount";
import { buildCatalog } from "./catalog";
import {
  artOfFood,
  drawnCount,
  fmtNutValue,
  gramsPerDrawn,
  logAmount,
  MAX_DRAWN,
  measuresOf,
  notesFor,
  NUT_KEYS,
  NUTS,
  nutValue,
  piecesText,
  ranking,
  spoonText,
  startGrams,
} from "./nuts";
import { SOURCES } from "./sources";

const catalog = buildCatalog([], []);
const nut = (art: string) => NUTS.find((n) => n.art === art)!;
const foodOf = (art: string, kind = 0) => catalog.foodsById.get(nut(art).variants[kind].foodId)!;
const all = NUTS.flatMap((n) => n.variants.map((v) => ({ n, v })));

describe("the list", () => {
  it("has every nut and seed people asked for, and every one is a real food with a drawing", () => {
    expect(NUTS.map((n) => n.art)).toEqual(expect.arrayContaining(["chia", "almond", "cashew", "pumpkin", "sunflower", "flax", "sesame", "walnut", "pistachio", "hazelnut", "peanut"]));
    expect(new Set(NUTS.map((n) => n.art)).size).toBe(NUTS.length);
    for (const { n, v } of all) {
      expect(catalog.foodsById.has(v.foodId), `${n.name} ${v.label}`).toBe(true);
      expect(ART_NAMES, n.name).toContain(n.art);
      expect(artOfFood(v.foodId), n.name).toBe(n.art);
    }
    expect(artOfFood("usda-168878")).toBeUndefined(); // rice has no drawing
  });

  it("drawings are made of shapes, nothing else, and a mix is drawn nut by nut", () => {
    for (const art of ART_NAMES) {
      expect(nutLayers(art).length, art).toBeGreaterThan(100);
      expect(nutLayers(art), art).not.toMatch(/script|href|on\w+=|NaN|undefined/i);
    }
    expect(nutLayers("not a nut")).toBe("");
    expect(nutSvgFile("almond", 50)).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(artParts("almond")).toEqual(["almond"]);
    for (const part of artParts("mixed")) expect(ART_NAMES).toContain(part);
  });
});

describe("spoons, handfuls and pieces", () => {
  it("chia: a tablespoon is 10.5 g (168 g a cup), with the numbers of that amount", () => {
    const v = nut("chia").variants[0];
    expect(v).toMatchObject({ tsp: 3.5, tbsp: 10.5, spoonFrom: "fndds" });
    expect(nutValue(v, foodOf("chia"), "kcal", v.tbsp)).toBeCloseTo(51.0, 1); // 486 x 0.105
    expect(nutValue(v, foodOf("chia"), "fiber", v.tbsp)).toBeCloseTo(3.6, 1); // 34.4 x 0.105
    expect(nutValue(v, foodOf("chia"), "fiber", 100)).toBe(34.4);
    expect(spoonText(v)).toContain("168 g");
  });

  it("spoons come from the USDA rows: sunflower 140 g a cup, hemp 3 tbsp = 30 g, flax whole and ground", () => {
    expect(nut("sunflower").variants[0].tbsp).toBe(8.8); // 140 / 16 = 8.75
    expect(nut("pumpkin").variants[0].tbsp).toBe(8.1); // 129 / 16
    expect(nut("hemp").variants[0].tbsp).toBe(10);
    expect(nut("peanutbutter").variants[0].tbsp).toBe(16); // 2 tbsp = 32 g
    expect(nut("flax").variants.map((v) => v.tbsp)).toEqual([10.3, 7]);
    expect(nut("cashew").variants[0].spoonFrom).toBe("twin");
    expect(spoonText(nut("coconut").variants[1])).toContain("our own estimate");
  });

  it("a tablespoon is about three teaspoons everywhere", () => {
    for (const { n, v } of all) expect(v.tbsp / v.tsp, n.name).toBeGreaterThan(2.4);
    for (const { n, v } of all) expect(v.tbsp / v.tsp, n.name).toBeLessThan(3.6);
  });

  it("the sizes in the food list are the same spoons", () => {
    for (const { n, v } of all.filter((x) => x.n.art !== "flax" && x.v.spoonFrom !== "own")) {
      const size = catalog.foodsById.get(v.foodId)!.portions.find(([label]) => label.startsWith("1 tbsp"));
      if (size) expect(size[1], n.name).toBe(v.tbsp);
    }
  });

  it("offers spoons for seeds, pieces for nuts, no handful of nut butter", () => {
    const ids = (art: string) => measuresOf(nut(art), nut(art).variants[0]).map((m) => m.id);
    expect(ids("chia")).toEqual(["tsp", "tbsp", "handful", "100"]);
    expect(ids("almond")).toEqual(["piece", "tbsp", "handful", "100"]);
    expect(ids("cashew")).toEqual(["tbsp", "handful", "100"]); // the source has no weight of one cashew
    expect(ids("tahini")).toEqual(["tsp", "tbsp", "100"]);
    expect(ids("cumin")).toEqual(["tsp", "tbsp", "100"]);
  });

  it("counts almonds, but not pine nuts", () => {
    const almond = nut("almond").variants[0];
    expect(measuresOf(nut("almond"), almond)[0]).toEqual({ id: "piece", label: "10 almonds", grams: 12 });
    expect(piecesText(almond, 30)).toBe("about 25 almonds");
    expect(piecesText(almond, 1.2)).toBe("about 1 almond");
    expect(measuresOf(nut("brazil"), nut("brazil").variants[0])[0]).toEqual({ id: "piece", label: "1 nut", grams: 5 });
    expect(piecesText(nut("pine").variants[0], 30)).toBeNull();
    expect(piecesText(nut("chia").variants[0], 10)).toBeNull();
  });

  it("starts with a spoon of seeds and a handful of nuts", () => {
    expect(startGrams(nut("chia"), nut("chia").variants[0])).toBe(10.5);
    expect(startGrams(nut("almond"), nut("almond").variants[0])).toBe(30);
    expect(startGrams(nut("cumin"), nut("cumin").variants[0])).toBe(2.1);
  });

  it("logs as the food's own size when it is exactly that, otherwise in grams", () => {
    const chia = foodOf("chia");
    expect(logAmount(chia, 10.5)).toEqual({ unit: "1 tbsp (10.5 g)", quantity: 1 });
    expect(logAmount(chia, 23)).toEqual({ unit: "g", quantity: 23 });
    expect(amountInBase(chia, logAmount(chia, 10.5))).toBe(10.5);
    expect(amountNutrients({ kind: "food", food: foodOf("almond") }, logAmount(foodOf("almond"), 30)).kcal).toBeCloseTo(173.7, 1);
  });
});

describe("the picture", () => {
  it("draws a real piece where its weight is known, and never too many", () => {
    const almond = nut("almond");
    expect(drawnCount(almond, almond.variants[0], 30)).toBe(25);
    expect(drawnCount(almond, almond.variants[0], 0.5)).toBe(1);
    for (const { n, v } of all) {
      const at100 = drawnCount(n, v, 100);
      expect(at100, n.name).toBeLessThanOrEqual(MAX_DRAWN);
      expect(at100, n.name).toBeGreaterThan(5);
      expect(gramsPerDrawn(n, v), n.name).toBeGreaterThan(0);
    }
  });
});

describe("which one has the most", () => {
  const main = NUTS.filter((n) => n.group === "seeds" || n.group === "nuts");

  it("sorts by the value, best first", () => {
    for (const { key } of NUT_KEYS) {
      for (const by of ["tbsp", "handful", "100"] as const) {
        const { rows, unknown } = ranking(main, catalog.foodsById, key, by);
        const values = rows.map((r) => r.value);
        expect(values).toEqual([...values].sort((a, b) => b - a));
        expect(rows.length + unknown).toBe(main.length);
      }
    }
  });

  it("chia has the most fibre per 100 g, hemp the most protein, flax the most omega-3, sunflower the most vitamin E", () => {
    const first = (key: Parameters<typeof ranking>[2]) => ranking(main, catalog.foodsById, key, "100").rows[0].item.art;
    expect(first("fiber")).toBe("chia");
    expect(first("protein")).toBe("hemp");
    expect(first("omega3")).toBe("flax");
    expect(first("vitE")).toBe("sunflower");
  });

  it("what the source does not know is left out, not counted as 0", () => {
    const { rows, unknown } = ranking(main, catalog.foodsById, "fiber", "100");
    expect(rows.some((r) => r.item.art === "watermelon")).toBe(false); // USDA has no fibre number for it
    expect(unknown).toBe(2);
    expect(nutValue(nut("watermelon").variants[0], foodOf("watermelon"), "fiber", 30)).toBeNull();
  });

  it("says when the source lists all 18:3 fats together", () => {
    expect(nut("chia").variants[0].omega3All).toBeUndefined(); // measured as omega-3
    expect(nut("flax").variants[0].omega3All).toBe(true);
    expect(nut("walnut").variants[0].omega3All).toBe(true);
  });

  it("follows a food that was changed by hand", () => {
    const changed = buildCatalog([], [], [{ id: nut("chia").variants[0].foodId, changes: { per100g: { protein: 50 } }, updatedAt: 1 }]);
    expect(ranking(main, changed.foodsById, "protein", "100").rows[0].item.art).toBe("chia");
  });

  it("writes small and big numbers readably", () => {
    expect([0, 0.047, 1.74, 10.5, 335.2].map(fmtNutValue)).toEqual(["0", "0.05", "1.7", "10.5", "335"]);
  });
});

describe("good to know", () => {
  it("every note has a source people can open", () => {
    for (const n of NUTS) for (const note of notesFor(n)) expect(SOURCES[note.source].url, n.name).toMatch(/^https:\/\//);
  });

  it("warns about Brazil nuts (pregnancy, children) and ground flax seeds", () => {
    expect(notesFor(nut("brazil")).map((n) => n.text).join(" ")).toMatch(/pregnant.*1 to 2/);
    expect(notesFor(nut("flax")).map((n) => n.text).join(" ")).toContain("15 to 20 g");
    expect(notesFor(nut("brazil")).some((n) => /handful/.test(n.text))).toBe(false); // never a handful of these
  });

  it("names the EU allergens, and only those", () => {
    const allergen = (art: string) => notesFor(nut(art)).find((n) => n.text.startsWith("Allergen"))?.text;
    expect(allergen("almond")).toContain("almonds");
    expect(allergen("peanut")).toContain("peanuts");
    expect(allergen("tahini")).toContain("sesame");
    expect(allergen("mustard")).toContain("mustard");
    for (const art of ["chia", "pumpkin", "sunflower", "pine", "coconut", "flax"]) expect(allergen(art), art).toBeUndefined();
  });
});
