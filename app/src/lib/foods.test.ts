/**
 * foods.test.ts - checks the food basics: ml and pieces, diet tags and filters, categories, changes to built-in
 * foods with Reset, and fibre that is not known.
 * Run with: npm test
 */
import { describe, expect, it } from "vitest";
import {
  amountInBase,
  amountInMl,
  amountLabel,
  amountNutrients,
  amountReading,
  amountToEdit,
  convertAmount,
  defaultAmount,
  entryFields,
  foodSubtitle,
  nutrientsPer100,
  plainUnits,
  portionStep,
  type Pickable,
} from "./amount";
import { BUILTIN_FOODS, BUILTIN_RECIPES, buildCatalog, originalFood } from "./catalog";
import { CATEGORY_IDS, categoryLabel, categoryOf } from "./categories";
import { dishDiet, getDietFilter, matchesDiet, setDietFilter } from "./diet";
import { applyEdit, changesBetween } from "./foodEdits";
import { checkFoodValues, fromFormValues, toFormValues } from "./foodForm";
import { fmtFiber } from "./format";
import { addNutrients, nutrientsForGrams, roundNutrients, sumNutrients } from "./nutrition";
import type { Food, LogEntry, Recipe } from "./types";

const catalog = buildCatalog([], []);
const food = (id: string) => catalog.foodsById.get(id)!;
const pick = (f: Food): Pickable => ({ kind: "food", food: f });
const milk = food("usda-171265");
const rice = food("usda-168878");
const egg = food("usda-171287");

/** A cola typed in from a can: "per 100 ml", so its weight is not known. */
const cola: Food = {
  id: "my-cola", name: "Cola", category: "drinks", aliases: [], source: { type: "custom" }, base: "ml", diet: "vegan",
  per100g: { kcal: 42, protein: 0, carbs: 10.6, fat: 0, fiber: null, sugar: 10.6, satFat: 0, salt: 0 },
  portions: [["1 can", 330]],
};

describe("ml and pieces", () => {
  it("measures milk in ml with its real weight (244 g per US cup = 1.031 g per ml)", () => {
    expect(plainUnits(milk)).toEqual(["ml", "g"]);
    expect(amountInBase(milk, { unit: "ml", quantity: 200 })).toBeCloseTo(206.2);
    expect(amountInMl(milk, { unit: "g", quantity: 206.2 })).toBeCloseTo(200);
    expect(amountNutrients(pick(milk), { unit: "ml", quantity: 100 }).kcal).toBeCloseTo(61 * 1.031);
    expect(nutrientsPer100(milk).kcal).toBeCloseTo(62.9, 1); // per 100 ml
    expect(nutrientsPer100(milk, "g").kcal).toBe(61);
    expect(defaultAmount(pick(milk))).toEqual({ unit: "1 glass (250 ml)", quantity: 1 });
    expect(amountReading(milk, { unit: "1 glass (250 ml)", quantity: 2 })).toBe("500 ml");
  });

  it("solid food has no ml, and yogurt stays per 100 g", () => {
    expect(plainUnits(rice)).toEqual(["g"]);
    expect(amountInMl(rice, { unit: "g", quantity: 100 })).toBeNull();
    expect(plainUnits(food("usda-171284"))).toEqual(["g"]);
    expect(foodSubtitle(rice)).toBe("100 g · 130 kcal · 2.7 g protein");
    expect(foodSubtitle(milk)).toMatch(/^100 ml · 63 kcal/);
  });

  it("a drink from a per-100-ml label is only measured in ml, no weight is made up", () => {
    expect(plainUnits(cola)).toEqual(["ml"]);
    const e = entryFields(pick(cola), { unit: "1 can", quantity: 1 }, "2026-11-29", "snack");
    expect(e).toMatchObject({ ml: 330, amountLabel: "1 can", grams: undefined });
    expect(e.nutrients.kcal).toBe(139); // 3.3 x 42
    expect(amountLabel(pick(cola), { unit: "ml", quantity: 200 })).toBe("200 ml");
  });

  it("converts between units and never loses the amount", () => {
    expect(convertAmount(milk, { unit: "ml", quantity: 250 }, "g")).toEqual({ unit: "g", quantity: 258 });
    expect(convertAmount(milk, { unit: "1 glass (250 ml)", quantity: 1 }, "ml")).toEqual({ unit: "ml", quantity: 250 });
    expect(convertAmount(rice, { unit: "g", quantity: 80 }, "1 bowl (150 g)")).toEqual({ unit: "1 bowl (150 g)", quantity: 1 });
  });

  it("counts eggs in EU sizes, one by one", () => {
    const sizes = egg.portions.filter(([label]) => label.startsWith("1 egg")).map(([label]) => label);
    expect(sizes).toEqual(["1 egg, size M (51 g)", "1 egg, size L (60 g)", "1 egg, size S (47 g)", "1 egg, size XL (64 g)"]);
    expect(amountLabel(pick(egg), { unit: "1 egg, size M (51 g)", quantity: 3 })).toBe("3 x egg, size M (51 g)");
    expect(amountNutrients(pick(egg), { unit: "1 egg, size M (51 g)", quantity: 2 }).kcal).toBeCloseTo(egg.per100g.kcal * 1.02);
    expect(portionStep("1 egg, size M (51 g)")).toBe(1);
    expect(portionStep("1 slice (29 g)")).toBe(1);
    expect(portionStep("1 cup (158 g)")).toBe(0.5);
  });

  it("every liquid has a believable weight, and its ml portions match it", () => {
    const liquids = BUILTIN_FOODS.filter((f) => f.gramsPerMl);
    expect(liquids.length).toBeGreaterThan(10);
    for (const f of liquids) {
      for (const [label, grams] of f.portions) {
        const ml = /^[^,]*\((\d+) ml\)$/.exec(label)?.[1];
        if (ml) expect(Math.abs(grams - Number(ml) * f.gramsPerMl!), `${f.name} ${label}`).toBeLessThan(0.1);
      }
    }
  });

  it("opens an old entry whose portion is gone with the same amount", () => {
    const entry = { kind: "food", unit: "1 old size", quantity: 2, grams: 90 } as LogEntry;
    expect(amountToEdit(pick(rice), entry)).toEqual({ unit: "g", quantity: 90 });
    expect(amountToEdit(pick(cola), { kind: "food", unit: "1 old can", quantity: 1, ml: 500 } as LogEntry)).toEqual({ unit: "ml", quantity: 500 });
  });
});

describe("diet tags and filters", () => {
  it("every built-in food has exactly one tag and a known category", () => {
    for (const f of BUILTIN_FOODS) {
      expect(["vegan", "vegetarian", "egg", "fish", "meat", "unknown"], f.name).toContain(f.diet);
      expect(CATEGORY_IDS, f.name).toContain(f.category);
    }
  });

  it("vegetarian includes eggs, 'no eggs' takes them out, vegan is plants only, not sure is never shown", () => {
    const shown = (show: "all" | "vegetarian" | "vegan", noEggs = false) =>
      (["vegan", "vegetarian", "egg", "fish", "meat", "unknown"] as const).filter((d) => matchesDiet(d, { show, noEggs }));
    expect(shown("all")).toHaveLength(6);
    expect(shown("vegetarian")).toEqual(["vegan", "vegetarian", "egg"]);
    expect(shown("vegetarian", true)).toEqual(["vegan", "vegetarian"]);
    expect(shown("vegan", true)).toEqual(["vegan"]);
    expect(matchesDiet(undefined, { show: "vegetarian", noEggs: false })).toBe(false); // own foods without a tag
  });

  it("no animal food is tagged vegan", () => {
    const animal = /milk, (whole|low|skim)|curd|yogurt|cheese|quark|skyr|^butter$|ghee|egg|honey|chicken|lamb|salmon|tuna|shrimp|whey|gouda|mozz|ricotta/i;
    const wrong = BUILTIN_FOODS.filter((f) => f.diet === "vegan" && animal.test(f.name) && !/eggplant/.test(f.name));
    expect(wrong.map((f) => f.name)).toEqual([]);
  });

  it("a dish takes the strongest tag of its ingredients", () => {
    const tag = (id: string) => catalog.recipesById.get(id)!.diet;
    expect(tag("r-chicken-curry")).toBe("meat"); // also has curd
    expect(tag("r-omelette")).toBe("egg");
    expect(tag("r-curd-rice")).toBe("vegetarian");
    expect(tag("r-roti")).toBe("vegan");
    const broken: Recipe = { ...BUILTIN_RECIPES[0], ingredients: [{ foodId: "gone", grams: 5 }] };
    expect(dishDiet(broken, catalog.foodsById)).toBe("unknown");
  });

  it("remembers the choice", () => {
    setDietFilter({ show: "vegetarian", noEggs: true });
    expect(getDietFilter()).toEqual({ show: "vegetarian", noEggs: true });
    localStorage.setItem("gramometer-diet", "{broken");
    expect(getDietFilter()).toEqual({ show: "all", noEggs: false });
    localStorage.removeItem("gramometer-diet");
  });
});

describe("categories", () => {
  it("own foods saved with the old words land in a new category", () => {
    expect(categoryOf("Grains & breads")).toBe("grains");
    expect(categoryOf("My foods")).toBe("other");
    expect(categoryOf("something else")).toBe("other");
    expect(categoryLabel("fruits")).toBe("Fruits");
    const c = buildCatalog([{ ...cola, category: "Dairy & eggs" }], []);
    expect(c.foodsById.get("my-cola")?.category).toBe("dairy");
  });
});

describe("changing a built-in food", () => {
  it("saves only the difference, and the original is never touched", () => {
    const before = JSON.stringify(milk);
    const changes = changesBetween(milk, { ...milk, per100g: { ...milk.per100g, fat: 3.5, kcal: 64 } });
    expect(changes).toEqual({ per100g: { fat: 3.5, kcal: 64 } });
    const c = buildCatalog([], [], [{ id: milk.id, changes: changes!, updatedAt: 1 }]);
    const edited = c.foodsById.get(milk.id)!;
    expect(edited).toMatchObject({ edited: true, name: milk.name, gramsPerMl: milk.gramsPerMl });
    expect(edited.per100g).toMatchObject({ fat: 3.5, kcal: 64, protein: milk.per100g.protein });
    expect(JSON.stringify(originalFood(milk.id))).toBe(before);
    expect(changesBetween(milk, edited)).toEqual(changes); // editing again keeps the same difference
    expect(changesBetween(milk, { ...milk })).toBeNull();
  });

  it("dishes with that food follow", () => {
    const c = buildCatalog([], [], [{ id: milk.id, changes: { per100g: { kcal: 161 } }, updatedAt: 1 }]);
    const chai = (x: typeof c) => x.recipesById.get("r-chai")!.perServing.kcal; // 100 g milk in one cup
    expect(chai(c) - chai(catalog)).toBeCloseTo(100);
  });

  it("can remove a brand, and a change to a food that left the app does nothing", () => {
    const quark = food("off-4056489423898");
    const changes = changesBetween(quark, { ...quark, brand: undefined })!;
    expect(applyEdit(quark, { id: quark.id, changes, updatedAt: 1 }).brand).toBeUndefined();
    expect(buildCatalog([], [], [{ id: "usda-0", changes: { name: "x" }, updatedAt: 1 }]).foods).toHaveLength(catalog.foods.length);
  });

  it("turning per 100 g into per 100 ml and back changes nothing", () => {
    for (const f of BUILTIN_FOODS.filter((x) => x.gramsPerMl)) {
      const back = fromFormValues(toFormValues(f.per100g, f.gramsPerMl), f.per100g, f.gramsPerMl);
      expect(changesBetween(f, { ...f, per100g: back }), f.name).toBeNull();
    }
    const shown = toFormValues(milk.per100g, milk.gramsPerMl);
    const typed = fromFormValues({ ...shown, kcal: 66 }, milk.per100g, milk.gramsPerMl);
    expect(typed.kcal).toBeCloseTo(66 / 1.031, 1);
    expect(typed.fat).toBe(milk.per100g.fat);
  });
});

describe("foods that leave the list", () => {
  it("are hidden, but dishes that use them keep their numbers", () => {
    const builtin = BUILTIN_FOODS.map((f) => (f.id === "usda-168893" ? { ...f, retired: true } : f));
    const c = buildCatalog([], [], [], builtin);
    expect(c.foods.some((f) => f.id === "usda-168893")).toBe(false);
    expect(c.recipesById.get("r-roti")!.missingFoodIds).toEqual([]);
    expect(c.recipesById.get("r-roti")!.perServing).toEqual(catalog.recipesById.get("r-roti")!.perServing);
  });
});

describe("fibre that is not known", () => {
  const unknown = { ...rice.per100g, fiber: null };

  it("stays not known for one food, and a sum says 'at least' instead of hiding a 0", () => {
    expect(fmtFiber(nutrientsForGrams(unknown, 200))).toBe("not known");
    const sum = addNutrients(unknown, rice.per100g);
    expect(sum).toMatchObject({ fiber: rice.per100g.fiber, fiberPartial: true });
    expect(fmtFiber(sum)).toBe("at least 0.4 g");
    expect(roundNutrients(sumNutrients([sum, rice.per100g])).fiberPartial).toBe(true);
    expect(sumNutrients([rice.per100g, rice.per100g]).fiberPartial).toBeUndefined();
  });

  it("a dish with such a food says it too", () => {
    const c = buildCatalog([{ ...cola, base: undefined }], [
      { id: "myr-1", name: "x", aliases: [], servings: 2, servingLabel: "bowl", note: "", ingredients: [{ foodId: "my-cola", grams: 100 }, { foodId: rice.id, grams: 100 }] },
    ]);
    expect(fmtFiber(c.recipesById.get("myr-1")!.perServing)).toBe("at least 0.2 g");
  });

  it("shrimp has no fibre number at the source, so it is not a 0", () => {
    expect(food("usda-175179").per100g.fiber).toBeNull();
  });
});

describe("the food form", () => {
  const label = { kcal: 250, fat: 10, satFat: 2, carbs: 30, sugar: 5, protein: 8, salt: 1 };

  it("needs the seven EU label values, fibre is optional", () => {
    expect(checkFoodValues("x", label)).toEqual({ errors: [], warning: null });
    for (const key of Object.keys(label)) {
      expect(checkFoodValues("x", { ...label, [key]: null }).errors, key).toHaveLength(1);
    }
  });

  it("every built-in food can be opened and saved without a complaint, also per 100 ml", () => {
    for (const f of BUILTIN_FOODS) {
      for (const factor of f.gramsPerMl ? [1, f.gramsPerMl] : [1]) {
        const before = toFormValues(f.per100g, factor);
        expect(checkFoodValues(f.name, before, { before, unit: factor === 1 ? "g" : "ml" }).errors, f.name).toEqual([]);
      }
    }
  });

  it("when editing, only what was touched is judged", () => {
    const before = toFormValues(milk.per100g); // USDA: 5.0 g sugar, 4.8 g carbohydrate
    expect(checkFoodValues("Milk", { ...before, kcal: 64 }, { before }).errors).toEqual([]);
    expect(checkFoodValues("Milk", { ...before, sugar: 9 }, { before }).errors).toHaveLength(1);
    expect(checkFoodValues("Milk", { ...before, salt: null }, { before }).errors).toHaveLength(1);
    const dal = toFormValues(food("usda-172436").per100g); // no sugar value at the source
    expect(checkFoodValues("Dal", { ...dal, kcal: 340 }, { before: dal }).errors).toEqual([]);
  });

  it("thick drinks may have more than 100 g in 100 ml, solid food may not", () => {
    const syrup = { kcal: 440, fat: 0, satFat: 0, carbs: 110, sugar: 110, protein: 0, salt: 0 };
    expect(checkFoodValues("Syrup", syrup, { unit: "ml" }).errors).toEqual([]);
    expect(checkFoodValues("Syrup", syrup).errors).toHaveLength(1);
  });
});
