/**
 * micros.test.ts - checks the vitamin and mineral rules: reference values by sex and age, adding food and
 * supplements, the vitamin D unit change, and the upper-limit warnings.
 * Every expected number can be checked by hand against the sources in MICRO_RULES (micros.ts).
 * Run with: npm test
 */
import { describe, expect, it } from "vitest";
import { BUILTIN_FOODS } from "./catalog";
import {
  checkSupplement,
  dayMicros,
  fmtMicro,
  hasMicroData,
  iuToMicrograms,
  microgramsToIu,
  microTargets,
  supplementMicros,
  upperLimitWarnings,
} from "./micros";
import { nutrientsForGrams, roundNutrients, sumNutrients } from "./nutrition";
import type { Nutrients, Supplement, SupplementLog } from "./types";

/** A food item with only the vitamins we care about in a test; the rest is filler. */
function item(micros: Partial<Nutrients>): Nutrients {
  return { kcal: 100, protein: 5, carbs: 10, fat: 3, fiber: 2, sugar: null, satFat: null, salt: null, ...micros };
}

/** A supplement taken on a day, with the given snapshot. */
function log(micros: SupplementLog["micros"]): SupplementLog {
  return { id: "l1", date: "2026-11-27", supplementId: "s1", name: "Test", doses: 1, micros, createdAt: 1, updatedAt: 1 };
}

const vitD1000: Supplement = {
  id: "s1", name: "Vitamin D3 1000 IU", doseLabel: "1 tablet", usualDoses: 1, updatedAt: 1,
  perDose: { iron: 0, calcium: 0, b12: 0, vitD: 25 },
};

describe("reference values (DGE)", () => {
  it("men: 11 mg iron, 1000 mg calcium, 4 µg B12, 20 µg vitamin D", () => {
    const t = microTargets("male", 27);
    expect(t.iron.reference).toBe(11);
    expect(t.calcium.reference).toBe(1000);
    expect(t.b12.reference).toBe(4);
    expect(t.vitD.reference).toBe(20);
  });

  it("women: 16 mg iron before 51, 14 mg from 51 (DGE groups)", () => {
    expect(microTargets("female", 30).iron.reference).toBe(16);
    expect(microTargets("female", 50).iron.reference).toBe(16);
    expect(microTargets("female", 51).iron.reference).toBe(14);
  });

  it("upper limits (EFSA): calcium 2500 mg, vitamin D 100 µg, iron 40 mg, none for B12", () => {
    const t = microTargets("male", 27);
    expect(t.calcium.max).toBe(2500);
    expect(t.vitD.max).toBe(100);
    expect(t.iron.max).toBe(40);
    expect(t.b12.max).toBeNull();
  });
});

describe("adding up", () => {
  it("food and supplements add together, and 'not known' counts as 0", () => {
    const day = dayMicros(
      [item({ iron: 2.5, calcium: 300, b12: 0.5, vitD: 1 }), item({}) /* logged before vitamins were added */],
      [log({ iron: 0, calcium: 0, b12: 0, vitD: 25 })],
    );
    expect(day.food).toEqual({ iron: 2.5, calcium: 300, b12: 0.5, vitD: 1 });
    expect(day.supplements.vitD).toBe(25);
    expect(day.total.vitD).toBe(26);
  });

  it("knows which items have vitamin numbers", () => {
    expect(hasMicroData(item({ iron: 0 }))).toBe(true); // 0 is a real measured value
    expect(hasMicroData(item({}))).toBe(false); // an entry from before this feature
    expect(hasMicroData(item({ iron: null, calcium: null, b12: null, vitD: null }))).toBe(false);
  });

  it("scales per 100 g to a portion and keeps 'not known' as null", () => {
    // 250 g milk with 113 mg calcium per 100 g = 282.5 mg, stored as 283 (whole mg)
    const milk = item({ calcium: 113, b12: 0.45, iron: null });
    const glass = roundNutrients(nutrientsForGrams(milk, 250));
    expect(glass.calcium).toBe(283);
    expect(glass.b12).toBeCloseTo(1.13);
    expect(glass.iron).toBeNull();
    expect(sumNutrients([glass, glass]).calcium).toBe(566);
  });

  it("a supplement snapshot is doses x one dose", () => {
    expect(supplementMicros(vitD1000, 2).vitD).toBe(50);
  });
});

describe("vitamin D units", () => {
  it("1000 IU = 25 µg, and back", () => {
    expect(iuToMicrograms(1000)).toBe(25);
    expect(microgramsToIu(20)).toBe(800);
  });
});

describe("upper-limit warnings", () => {
  const t = microTargets("male", 27);

  it("no warning on a normal day with a 1000 IU tablet", () => {
    const day = dayMicros([item({ iron: 12, calcium: 900, b12: 3, vitD: 3 })], [log(supplementMicros(vitD1000, 1))]);
    expect(upperLimitWarnings(day, t)).toEqual([]);
  });

  it("warns over 100 µg vitamin D and says how much came from supplements", () => {
    const day = dayMicros([item({ vitD: 2 })], [log({ iron: 0, calcium: 0, b12: 0, vitD: 125 })]); // a 5000 IU tablet
    const w = upperLimitWarnings(day, t);
    expect(w).toHaveLength(1);
    expect(w[0].key).toBe("vitD");
    expect(w[0].text).toContain("127 µg");
    expect(w[0].text).toContain("125 µg of it is from supplements");
  });

  it("iron over 40 mg is called a 'safe level', not an upper limit", () => {
    const day = dayMicros([item({ iron: 15 })], [log({ iron: 30, calcium: 0, b12: 0, vitD: 0 })]);
    expect(upperLimitWarnings(day, t)[0].text).toContain("safe level of 40 mg");
  });

  it("never warns for B12, even at 1000 µg (no upper limit)", () => {
    const day = dayMicros([], [log({ iron: 0, calcium: 0, b12: 1000, vitD: 0 })]);
    expect(upperLimitWarnings(day, t)).toEqual([]);
  });
});

describe("checking a supplement before saving", () => {
  const t = microTargets("female", 30);
  const base = { name: "Calcium + D3", doseLabel: "1 tablet", usualDoses: 1, perDose: { iron: 0, calcium: 500, b12: 0, vitD: 10 } };

  it("a normal supplement passes", () => {
    expect(checkSupplement(base, t)).toEqual({ errors: [], warnings: [] });
  });

  it("needs a name, a dose and at least one amount", () => {
    expect(checkSupplement({ ...base, name: " " }, t).errors).toContain("Give the supplement a name.");
    expect(checkSupplement({ ...base, perDose: { iron: 0, calcium: 0, b12: 0, vitD: 0 } }, t).errors).toHaveLength(1);
    expect(checkSupplement({ ...base, usualDoses: 0 }, t).errors).toContain("Doses a day must be more than 0.");
  });

  it("warns (does not block) when the daily doses alone pass a limit: 6 x 500 mg calcium = 3000 mg", () => {
    const c = checkSupplement({ ...base, usualDoses: 6 }, t);
    expect(c.errors).toEqual([]);
    expect(c.warnings[0]).toContain("3,000 mg");
  });
});

describe("built-in food data", () => {
  it("almost every built-in food has vitamin numbers, and the plain (not enriched) values are used", () => {
    const withData = BUILTIN_FOODS.filter((f) => hasMicroData(f.per100g));
    expect(withData.length).toBeGreaterThan(110);
    const rice = BUILTIN_FOODS.find((f) => f.id === "usda-168878")!;
    expect(rice.per100g.iron).toBeLessThan(0.5); // US enriched rice has 1.2 mg; plain rice about 0.2
    const milk = BUILTIN_FOODS.find((f) => f.id === "usda-171265")!;
    expect(milk.per100g.vitD).toBeLessThan(0.5); // US milk has vitamin D added; German milk does not
  });

  it("formats small and big numbers readably", () => {
    expect(fmtMicro(0.454, "b12")).toBe("0.45 µg");
    expect(fmtMicro(8.24, "iron")).toBe("8.2 mg");
    expect(fmtMicro(12.34, "iron")).toBe("12.3 mg");
    expect(fmtMicro(1000, "calcium")).toBe("1,000 mg");
  });
});
