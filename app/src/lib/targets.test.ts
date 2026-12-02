/**
 * targets.test.ts - checks the calculator against numbers worked out by hand.
 *
 * Each test writes the hand calculation in a comment, so you can redo it on paper.
 * Run with: npm test
 */
import { describe, expect, it } from "vitest";
import {
  ageFromBirthYear,
  birthYearFromAge,
  bmi,
  bmiCategory,
  bmrMifflin,
  checkOverrides,
  computeTargets,
  healthyWeightRange,
  validateBody,
  type BodyInput,
} from "./targets";
import { NO_OVERRIDES, type TargetOverrides } from "./types";

/** A typical input; each test changes only what it is about. */
function input(overrides: Partial<BodyInput> = {}): BodyInput {
  return {
    sex: "male",
    age: 26,
    heightCm: 175,
    weightKg: 78,
    activity: "light",
    goal: "lose",
    rateKgPerWeek: 0.5,
    overrides: NO_OVERRIDES,
    ...overrides,
  };
}

/** Your own targets, with only the given numbers set. */
function own(o: Partial<TargetOverrides>): TargetOverrides {
  return { ...NO_OVERRIDES, ...o };
}

describe("body basics", () => {
  it("BMI: 78 kg at 1.75 m is 78 / 3.0625 = 25.47", () => {
    expect(bmi(78, 175)).toBeCloseTo(25.47, 2);
  });

  it("WHO BMI groups", () => {
    expect(bmiCategory(18.4)).toBe("underweight");
    expect(bmiCategory(23.5)).toBe("healthy");
    expect(bmiCategory(25.2)).toBe("overweight");
    expect(bmiCategory(24.99)).toBe("healthy");
    expect(bmiCategory(25)).toBe("overweight");
    expect(bmiCategory(31)).toBe("obese1");
    expect(bmiCategory(34.99)).toBe("obese1");
    expect(bmiCategory(35)).toBe("obese2");
    expect(bmiCategory(40)).toBe("obese3");
  });

  it("healthy range for 175 cm: 18.5 x 3.0625 = 56.66 kg up to 24.9 x 3.0625 = 76.26 kg", () => {
    const r = healthyWeightRange(175);
    expect(r.minKg).toBeCloseTo(56.66, 2);
    expect(r.maxKg).toBeCloseTo(76.26, 2);
  });

  it("Mifflin-St Jeor: woman, 30 y, 165 cm, 60 kg = 600 + 1031.25 - 150 - 161 = 1320.25", () => {
    expect(bmrMifflin("female", 60, 165, 30)).toBeCloseTo(1320.25, 2);
    // man, 26 y, 175 cm, 78 kg = 780 + 1093.75 - 130 + 5 = 1748.75
    expect(bmrMifflin("male", 78, 175, 26)).toBeCloseTo(1748.75, 2);
  });

  it("age and birth year convert both ways", () => {
    const today = new Date(2026, 10, 25);
    expect(ageFromBirthYear(1999, today)).toBe(27);
    expect(birthYearFromAge(27, today)).toBe(1999);
  });
});

describe("validation", () => {
  it("refuses under 18 and silly numbers", () => {
    expect(validateBody({ age: 17, heightCm: 175, weightKg: 70 })).toHaveLength(1);
    expect(validateBody({ age: 30, heightCm: 17.5, weightKg: 70 })).toHaveLength(1);
    expect(validateBody({ age: 30, heightCm: 175, weightKg: 7 })).toHaveLength(1);
    expect(validateBody({ age: 30, heightCm: 175, weightKg: 70 })).toEqual([]);
  });
});

describe("suggested targets", () => {
  it("the standard case: man, 175 cm, 78 kg, light activity, lose 0.5 kg a week", () => {
    const t = computeTargets(input());
    // maintenance = 1748.75 x 1.375 = 2404.5; minus 0.5 x 7700 / 7 = 550 -> 1854.5 -> rounded to 1850
    expect(t.tdee).toBeCloseTo(2404.53, 1);
    expect(t.kcal).toBe(1850);
    expect(t.rateKgPerWeek).toBe(0.5);
    // protein: weight capped at the healthy top 76.26 kg x 1.6 = 122 g
    expect(t.protein).toBe(122);
    // fat: 1850 x 0.30 / 9 = 61.7 -> 62 g
    expect(t.fat).toBe(62);
    // fibre: max(30, 14 x 1.85 = 25.9) = 30 g
    expect(t.fiber).toBe(30);
    // carbs: (1850 - 122.01 x 4 - 61.67 x 9 - 30 x 2) / 4 = 186.7 -> 187 g
    expect(t.carbs).toBe(187);
    expect(t.suggested).toEqual({ kcal: 1850, protein: 122, fat: 62, fiber: 30, carbs: 187 });
    // saturated fat limit: 1850 x 0.10 / 9 = 20.6 -> 21 g
    expect(t.satFatMax).toBe(21);
    // 78 - 76.26 = 1.74 kg above the healthy range; (78 - 76.26) / 0.5 = 3.5 -> 4 weeks
    expect(t.healthyGapKg).toBeCloseTo(1.74, 2);
    expect(t.goalWeightKg).toBeCloseTo(76.26, 2);
    expect(t.weeksToGoal).toBe(4);
    expect(t.custom).toEqual([]);
    expect(t.notes).toEqual([]);
  });

  it("energy adds up: protein, fat, fibre and carbs together give the calorie target", () => {
    const t = computeTargets(input());
    const kcalFromParts = t.protein * 4 + t.fat * 9 + t.fiber * 2 + t.carbs * 4;
    expect(Math.abs(kcalFromParts - t.kcal)).toBeLessThan(10); // only rounding differences
  });

  it("caps the speed at 1% of body weight and never goes below the 1,200 kcal floor for women", () => {
    // woman, 30 y, 155 cm, 50 kg, sedentary: BMR = 500 + 968.75 - 150 - 161 = 1157.75, TDEE = 1389.3
    // asked 0.75 kg/week -> capped to 1% of 50 kg = 0.5 -> 1389.3 - 550 = 839 -> floor 1200
    const t = computeTargets(
      input({ sex: "female", age: 30, heightCm: 155, weightKg: 50, activity: "sedentary", rateKgPerWeek: 0.75 }),
    );
    expect(t.kcal).toBe(1200);
    // real speed: (1389.3 - 1200) x 7 / 7700 = 0.17 kg per week
    expect(t.rateKgPerWeek).toBeCloseTo(0.172, 3);
    // carbs at 30% fat would be (1200 - 320 - 360 - 60) / 4 = 115 g, under 130,
    // so fat drops to (1200 - 320 - 60 - 520) / 1200 = 25% = 33 g and carbs land on 130 g
    expect(t.fat).toBe(33);
    expect(t.carbs).toBe(130);
    expect(t.notes.map((n) => n.level)).toEqual(["info", "info", "info"]);
  });

  it("blocks losing weight when you are already at the bottom of the healthy range", () => {
    // 180 cm: healthy minimum = 18.5 x 3.24 = 59.9 kg; 58 kg is below it
    const t = computeTargets(input({ heightCm: 180, weightKg: 58 }));
    expect(t.goal).toBe("maintain");
    expect(t.requestedGoal).toBe("lose");
    expect(t.kcal).toBe(Math.round(t.tdee / 10) * 10);
    expect(t.notes[0].level).toBe("block");
    expect(t.healthyGapKg).toBeCloseTo(-1.94, 2); // 1.94 kg BELOW the healthy range
    expect(t.goalWeightKg).toBeCloseTo(59.94, 2);
  });

  it("does not cut calories when the daily burn is already at the floor", () => {
    // man, 60 y, 150 cm, 45 kg, sedentary: BMR = 450 + 937.5 - 300 + 5 = 1092.5, TDEE = 1311 < 1500
    const t = computeTargets(input({ age: 60, heightCm: 150, weightKg: 45, activity: "sedentary" }));
    expect(t.goal).toBe("maintain");
    expect(t.kcal).toBe(1310);
    expect(t.notes.some((n) => n.level === "block")).toBe(true);
  });

  it("small calorie targets: fat drops to 20% at most, then a warning if carbs are still under 130 g", () => {
    // woman, 40 y, 160 cm, 75 kg, sedentary, lose 0.75 -> floor 1200 kcal
    // protein = 63.74 kg (healthy top) x 1.6 = 102 g; fat at 20% = 240 kcal = 27 g
    // carbs = (1200 - 408 - 240 - 60) / 4 = 123 g -> warning
    const t = computeTargets(
      input({ sex: "female", age: 40, heightCm: 160, weightKg: 75, activity: "sedentary", rateKgPerWeek: 0.75 }),
    );
    expect(t.kcal).toBe(1200);
    expect(t.protein).toBe(102);
    expect(t.fat).toBe(27);
    expect(t.carbs).toBe(123);
    expect(t.notes.some((n) => n.text.includes("130 g"))).toBe(true);
  });

  it("maintain: calories equal maintenance, protein 1.2 g per kg", () => {
    const t = computeTargets(input({ goal: "maintain", weightKg: 70 }));
    expect(t.kcal).toBe(Math.round(t.tdee / 10) * 10);
    expect(t.dailyChangeKcal).toBeGreaterThan(-6);
    expect(t.protein).toBe(84); // 70 x 1.2
    expect(t.rateKgPerWeek).toBe(0);
    expect(t.healthyGapKg).toBe(0);
  });

  it("gain: +250 kcal for 0.25 kg a week, with a warning when BMI is already high", () => {
    const t = computeTargets(input({ goal: "gain", rateKgPerWeek: 0.25 }));
    // 2404.5 + 250 = 2654.5 -> 2650
    expect(t.kcal).toBe(2650);
    expect(t.notes[0].level).toBe("warn"); // BMI 25.5 is above the healthy range
  });

  it("notes that the formula was not tested above age 78", () => {
    const t = computeTargets(input({ age: 82, goal: "maintain" }));
    expect(t.notes[0].text).toContain("78");
  });
});

describe("your own targets", () => {
  it("own calories: carbs and the speed follow", () => {
    const t = computeTargets(input({ overrides: own({ kcal: 2000 }) }));
    expect(t.kcal).toBe(2000);
    expect(t.custom).toEqual(["kcal"]);
    expect(t.suggested.kcal).toBe(1850); // the suggestion is still known
    // carbs: (2000 - 122.01 x 4 - 61.67 x 9 - 30 x 2) / 4 = 224 g (fat stays at its suggested grams)
    expect(t.carbs).toBe(224);
    // 2000 - 2404.5 = -405 kcal a day -> 405 x 7 / 7700 = 0.37 kg a week
    expect(t.dailyChangeKcal).toBe(-405);
    expect(t.rateKgPerWeek).toBeCloseTo(0.368, 3);
  });

  it("own fibre: more fibre takes 2 kcal per g away from carbs", () => {
    const t = computeTargets(input({ overrides: own({ fiber: 40 }) }));
    expect(t.fiber).toBe(40);
    // 10 g more fibre = 20 kcal = 5 g less carbs: 187 -> 182
    expect(t.carbs).toBe(182);
  });

  it("calories under the safe floor: not allowed, and computeTargets still holds the floor", () => {
    const base = computeTargets(input());
    expect(checkOverrides(own({ kcal: 1300 }), base, "male").errors).toHaveLength(1);
    expect(computeTargets(input({ overrides: own({ kcal: 1300 }) })).kcal).toBe(1500);
  });

  it("warnings for unusual but allowed numbers, errors for impossible ones", () => {
    const base = computeTargets(input());
    expect(checkOverrides(own({ fiber: 70 }), base, "male")).toEqual({
      errors: [],
      warnings: [expect.stringContaining("Over 60 g")],
    });
    expect(checkOverrides(own({ protein: 10 }), base, "male").errors).toHaveLength(1);
    // 150 g fat = 1,350 kcal + 122 g protein = 488 + fibre 60 -> more than 1,850
    expect(checkOverrides(own({ fat: 150 }), base, "male").errors[0]).toContain("Lower one of them");
    expect(checkOverrides(NO_OVERRIDES, base, "male")).toEqual({ errors: [], warnings: [] });
  });
});
