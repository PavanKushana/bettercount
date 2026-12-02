/**
 * body.test.ts - checks the body report: numbers against hand calculations, the group borders,
 * and that the advice is safe (no weight loss for thin people, doctor first where it belongs).
 */
import { describe, expect, it } from "vitest";
import { bodyFatNavy, CHECKS, firstGoalKg, mayLose, missingFor, nextCheck, runCheck, suggestedGoal, type BodyFacts } from "./body";
import { SOURCES } from "./sources";
import { computeTargets, formatBmi } from "./targets";
import { NO_OVERRIDES } from "./types";

const facts = (o: Partial<BodyFacts> = {}): BodyFacts => ({
  sex: "male", age: 26, heightCm: 175, weightKg: 78, activity: "light",
  waistCm: 84, fatWaistCm: 86, neckCm: 38, hipCm: null, measuredBurn: null,
  heightUnit: "cm", weightUnit: "kg", ...o,
});
/** A weight that gives this BMI at 175 cm. */
const kgFor = (bmi: number) => bmi * 3.0625;
const adviceText = (f: BodyFacts) => runCheck("bmi", f)!.advice.map((a) => a.text).join(" ");

describe("BMI", () => {
  it("78 kg at 175 cm: 25.5, overweight, 1.7 kg above 76.3 kg", () => {
    const r = runCheck("bmi", facts())!;
    expect(r.value).toBe("25.5");
    expect(r.headline).toBe("Overweight");
    expect(r.meaning.join(" ")).toContain("56.7 kg to 76.3 kg");
    expect(r.meaning.join(" ")).toContain("1.7 kg above");
  });

  it.each([
    [18.49, "Underweight"], [18.5, "Healthy range"], [24.99, "Healthy range"], [25, "Overweight"], [29.99, "Overweight"],
    [30, "Obesity, class 1"], [34.99, "Obesity, class 1"], [35, "Obesity, class 2"], [40, "Obesity, class 3"],
  ])("BMI %s is: %s", (bmi, label) => {
    expect(runCheck("bmi", facts({ weightKg: kgFor(bmi) + 1e-9 }))!.headline).toBe(label);
  });

  it("the number on the screen never belongs to another group than the words", () => {
    expect(formatBmi(24.96)).toBe("24.96");
    expect(formatBmi(18.46)).toBe("18.46");
    expect(formatBmi(29.999)).toBe("29.99");
    expect(formatBmi(25.47)).toBe("25.5");
    expect(formatBmi(22)).toBe("22.0");
  });

  it("between 24.9 and 25: healthy, and no gap and no goal weight either", () => {
    const t = computeTargets({ ...facts({ weightKg: kgFor(24.95) }), activity: "light", goal: "maintain", rateKgPerWeek: 0, overrides: NO_OVERRIDES });
    expect(t.bmiCategory).toBe("healthy");
    expect(t.healthyGapKg).toBe(0);
    expect(t.goalWeightKg).toBeNull();
  });

  it("the first goal is 5%, or only the way back to the range when that is shorter", () => {
    expect(firstGoalKg(78, 175)).toBeCloseTo(1.7, 1); // 78 - 76.26
    expect(firstGoalKg(100, 175)).toBe(5);
  });

  it("underweight: doctor first, gain advice, and nothing about losing", () => {
    const thin = facts({ weightKg: kgFor(17.5) });
    const r = runCheck("bmi", thin)!;
    expect(r.advice[0].text).toMatch(/doctor/);
    expect(adviceText(thin)).toMatch(/300 to 500 kcal more/);
    expect(adviceText(thin)).not.toMatch(/0\.5 to 1 kg a week/);
    expect(mayLose(thin)).toBe(false);
    expect(suggestedGoal(thin)).toBe("gain");
  });

  it("class 2 and 3: doctor is the first advice, and no waist check", () => {
    const f = facts({ weightKg: kgFor(37), waistCm: null });
    expect(runCheck("bmi", f)!.advice[0].text).toMatch(/talk to a doctor first/);
    expect(adviceText(f)).not.toMatch(/waist check/);
    expect(missingFor("waist", f)).toEqual([]);
    expect(runCheck("waist", f)!.headline).toBe("Not used at your BMI");
    expect(nextCheck(["bmi"], f)).toBe("rest");
  });

  it("65 and older: doctor before losing", () => {
    expect(adviceText(facts({ age: 66 }))).toMatch(/65 or older/);
    expect(adviceText(facts({ age: 64 }))).not.toMatch(/65 or older/);
    expect(suggestedGoal(facts({ age: 66 }))).toBe("maintain");
    expect(suggestedGoal(facts({ age: 64 }))).toBe("lose");
  });

  it("healthy: no reason to lose or gain", () => {
    const f = facts({ weightKg: 70 });
    expect(adviceText(f)).toMatch(/no reason to lose or gain/);
    expect(suggestedGoal(f)).toBe("maintain");
  });

  it("pounds and feet are used in the words when the person picked them", () => {
    const r = runCheck("bmi", facts({ weightUnit: "lb", heightUnit: "ftin" }))!;
    expect(r.meaning.join(" ")).toContain("5 ft 9 in");
    expect(r.meaning.join(" ")).toContain("lb");
  });
});

describe("waist, calories and body fat", () => {
  it("84 / 175 = 0.48 is healthy, 87.5 is exactly half (increased), 105 is 0.6 (high)", () => {
    expect(runCheck("waist", facts())!.headline).toBe("Healthy range");
    expect(runCheck("waist", facts({ waistCm: 87.5 }))!.headline).toBe("Increased");
    expect(runCheck("waist", facts({ waistCm: 105 }))!.headline).toBe("High");
  });

  it("rest: 780 + 1093.75 - 130 + 5 = 1748.75; daily x 1.375 = 2404.5, shown as 2,400", () => {
    expect(runCheck("rest", facts())!.value).toBe("1,749");
    expect(runCheck("daily", facts())!.value).toBe("2,400");
  });

  it("the official activity range is shown next to the app's number", () => {
    expect(runCheck("daily", facts())!.meaning.join(" ")).toContain("2,448 to 2,955");
  });

  it("a measured burn replaces the formula", () => {
    expect(runCheck("daily", facts({ measuredBurn: 2610 }))!.value).toBe("2,610");
  });

  it("men: waist 86, neck 38, height 175 -> 495 / (1.0324 - 0.19077 x 1.68124 + 0.15456 x 2.24304) - 450 = 17.7% (the inch version of the formula: 17.8)", () => {
    expect(bodyFatNavy("male", 175, 86, 38, null)).toBeCloseTo(17.7, 1);
  });

  it("women: waist 70, hip 96, neck 32, height 165 -> 25.4%", () => {
    // girth 134: log 2.12710; height log 2.21748; 1.29579 - 0.74457 + 0.49006 = 1.04128; 495 / 1.04128 - 450 = 25.4
    expect(bodyFatNavy("female", 165, 70, 32, 96)).toBeCloseTo(25.4, 1);
  });

  it("numbers that do not fit give no result instead of nonsense", () => {
    expect(bodyFatNavy("male", 175, 38, 40, null)).toBeNull();
    expect(bodyFatNavy("female", 165, 70, 32, null)).toBeNull();
    expect(runCheck("fat", facts({ fatWaistCm: 38, neckCm: 40 }))!.value).toBe("-");
  });

  it("body fat is never called good or bad", () => {
    const r = runCheck("fat", facts())!;
    expect(r.tone).toBe("plain");
    expect(r.scale!.zones.every((z) => z.tone === "plain")).toBe(true);
    expect(r.limits).toMatch(/no official WHO scale/);
  });

  it("checks ask only for what is missing", () => {
    const f = facts({ waistCm: null, fatWaistCm: null, neckCm: null, activity: null, sex: "female" });
    expect(missingFor("bmi", f)).toEqual([]);
    expect(missingFor("waist", f)).toEqual(["waist"]);
    expect(missingFor("daily", f)).toEqual(["activity"]);
    expect(missingFor("fat", f)).toEqual(["fatWaist", "neck", "hip"]);
    expect(runCheck("fat", f)).toBeNull();
  });
});

describe("the report as a whole", () => {
  it("every check explains itself, has a source, a limit, and a working", () => {
    for (const c of CHECKS) {
      const r = runCheck(c.id, facts())!;
      expect(c.what.length, c.id).toBeGreaterThan(60);
      expect(r.sources.length, c.id).toBeGreaterThan(0);
      expect(r.limits.length, c.id).toBeGreaterThan(20);
      expect(r.working.length, c.id).toBeGreaterThan(0);
      expect(r.advice.length, c.id).toBeGreaterThan(0);
    }
  });

  it("every source is an https link", () => {
    for (const s of Object.values(SOURCES)) expect(s.url).toMatch(/^https:\/\//);
  });

  it("the guide goes BMI, waist, rest, daily, then stops", () => {
    expect(nextCheck([], facts())).toBe("bmi");
    expect(nextCheck(["bmi"], facts())).toBe("waist");
    expect(nextCheck(["bmi", "waist", "rest"], facts())).toBe("daily");
    expect(nextCheck(["bmi", "waist", "rest", "daily"], facts())).toBeNull();
  });
});
