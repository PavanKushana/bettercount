/**
 * targets.ts - turns your body numbers into daily targets: calories, protein, fat, carbs, fibre.
 *
 * Every rule has its source in the comment next to it, and all the numbers sit in one object (RULES),
 * so they can be checked in one place.
 *
 * Two steps:
 *  1. the app SUGGESTS targets from your body and goal (with the safety rules)
 *  2. you may set your OWN calories, protein, fat or fibre (checkOverrides keeps them inside hard limits);
 *     carbs always get the calories left over, so everything adds up
 *
 * These are "pure" functions: the same input always gives the same output, and they never touch
 * the database or the screen. That makes them easy to test (see targets.test.ts).
 */
import type { Activity, Goal, Sex, TargetOverrides } from "./types";

/** All health rules in one place. Change a number here and the whole app follows. */
export const RULES = {
  minAge: 18, // adults only
  maxAge: 90,
  formulaTestedMaxAge: 78, // Mifflin-St Jeor was built on people aged 19 to 78
  kcalPerKgBodyWeight: 7700, // the classic "3,500 kcal per pound" rule
  loseRates: [0.25, 0.5, 0.75], // kg per week you can pick (NHS / NICE: 0.5 to 1)
  gainRates: [0.25, 0.5], // kg per week you can pick
  gainSurplusPerKgPerWeek: 1000, // 0.25 kg/week -> +250 kcal, 0.5 -> +500 kcal (a slow gain on purpose)
  maxLossShareOfWeightPerWeek: 0.01, // at most 1% of body weight per week (Helms 2014)
  kcalFloor: { male: 1500, female: 1200 }, // Harvard Health minimums without supervision
  kcalMax: 5000, // a typing-mistake guard for your own calorie target
  // BMI groups (WHO, CDC): healthy is 18.5 to LESS than 25. healthyMax is only used to turn the range into kg.
  bmi: { healthyMin: 18.5, healthyMax: 24.9, overweightFrom: 25, obeseFrom: 30, obese2From: 35, obese3From: 40 },
  proteinPerKgDefault: { lose: 1.6, maintain: 1.2, gain: 1.6 },
  proteinPerKgMinimum: 0.83, // ICMR-NIN 2020 RDA for adults
  proteinPerKgHigh: 2.2, // above this: warning (more than most studies use)
  proteinMaxShareOfKcal: 0.35, // US acceptable range 10 to 35%
  fatShareOfKcal: 0.3, // WHO: total fat at most 30%
  fatMinShareOfKcal: 0.2, // US acceptable range is 20 to 35%
  fatMaxShareOfKcal: 0.35,
  satFatMaxShareOfKcal: 0.1, // WHO: saturated fat under 10%
  fiberMinGrams: 30, // DGE: at least 30 g a day
  fiberPer1000Kcal: 14, // US Adequate Intake
  fiberLowWarn: 25, // under this: warning (EFSA / WHO: at least 25 g)
  fiberHighWarn: 60, // over this: warning (raise fibre slowly, with water)
  carbMinGrams: 130, // US RDA for carbohydrate
  saltMaxGrams: 5, // WHO: under 5 g a day
  kcalPerGram: { protein: 4, carbs: 4, fat: 9, fiber: 2 }, // EU label rules
  // hard limits for your own targets: outside these the app does not save (typing mistakes)
  overrideLimits: { protein: [20, 400], fat: [10, 300], fiber: [10, 100] },
} as const;

/** Activity levels with their multiplier and the words shown in the app. */
export const ACTIVITY: Record<Activity, { factor: number; label: string; hint: string }> = {
  sedentary: { factor: 1.2, label: "Sedentary", hint: "Desk job or studying, little walking" },
  light: { factor: 1.375, label: "Light", hint: "Walking a lot, or exercise 1 to 3 days a week" },
  moderate: { factor: 1.55, label: "Moderate", hint: "Exercise 3 to 5 days a week" },
  active: { factor: 1.725, label: "Active", hint: "Hard exercise 6 to 7 days, or a physical job" },
  very_active: { factor: 1.9, label: "Very active", hint: "Physical job plus training" },
};

export type BmiCategory = "underweight" | "healthy" | "overweight" | "obese1" | "obese2" | "obese3";

/** Everything the calculator needs. Age is in years (the app stores birth year and converts). */
export interface BodyInput {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  goal: Goal;
  rateKgPerWeek: number;
  overrides: TargetOverrides;
  measuredBurn?: number | null; // kcal a day worked out from your own log and weight (weekly check-in); replaces the formula
}

/** A message shown next to the targets. "block" means the app changed your choice to keep you safe. */
export interface TargetNote {
  level: "info" | "warn" | "block";
  text: string;
}

/** The four numbers the app suggests (before your own changes), plus carbs. */
export interface MacroSet {
  kcal: number;
  protein: number;
  fat: number;
  fiber: number;
  carbs: number;
}

/** The result: your daily targets plus the in-between numbers (so the app can show the working). */
export interface Targets extends MacroSet {
  age: number;
  bmi: number;
  bmiCategory: BmiCategory;
  healthyMinKg: number;
  healthyMaxKg: number;
  healthyGapKg: number; // plus = above the healthy range, minus = below it, 0 = inside
  bmr: number;
  tdee: number; // maintenance: the calories that keep your weight the same
  requestedGoal: Goal;
  goal: Goal; // can differ from requestedGoal when a safety rule blocked it
  rateKgPerWeek: number; // the expected speed after the safety rules (0 when maintaining)
  dailyChangeKcal: number; // minus = eat less than you burn, plus = eat more
  proteinPerKg: number; // protein target divided by the reference weight
  proteinRefWeightKg: number;
  satFatMax: number;
  saltMax: number;
  goalWeightKg: number | null; // nearest edge of the healthy range, if you are outside it
  weeksToGoal: number | null;
  suggested: MacroSet; // what the app would pick without your changes
  custom: (keyof TargetOverrides)[]; // which numbers you set yourself
  notes: TargetNote[];
}

/**
 * Age in whole years from a birth year.
 * We only store the year (less personal data), so this can be off by up to one year.
 * One year of age changes the calorie result by 5 kcal, so that is fine.
 */
export function ageFromBirthYear(birthYear: number, today: Date = new Date()): number {
  return today.getFullYear() - birthYear;
}

/** The birth year for an age typed in today (the opposite of ageFromBirthYear). */
export function birthYearFromAge(age: number, today: Date = new Date()): number {
  return today.getFullYear() - age;
}

/** Body Mass Index: weight (kg) divided by height (m) squared. */
export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

/** Which BMI group a value falls into. */
export function bmiCategory(value: number): BmiCategory {
  const s = RULES.bmi;
  if (value < s.healthyMin) return "underweight";
  if (value < s.overweightFrom) return "healthy";
  if (value < s.obeseFrom) return "overweight";
  if (value < s.obese2From) return "obese1";
  if (value < s.obese3From) return "obese2";
  return "obese3";
}

/**
 * A BMI for the screen, with one decimal. When rounding would jump into the next group (24.96 is healthy,
 * but "25.0" looks overweight), it shows two decimals, cut off instead of rounded up.
 */
export function formatBmi(value: number): string {
  const one = value.toFixed(1);
  if (bmiCategory(Number(one)) === bmiCategory(value)) return one;
  return (Math.floor(value * 100 + 1e-9) / 100).toFixed(2);
}

/** The healthy weight range in kg for a height: BMI 18.5 to 24.9 turned back into kg. */
export function healthyWeightRange(heightCm: number): { minKg: number; maxKg: number } {
  const m2 = (heightCm / 100) ** 2;
  return { minKg: RULES.bmi.healthyMin * m2, maxKg: RULES.bmi.healthyMax * m2 };
}

/**
 * Resting calorie burn (BMR) with the Mifflin-St Jeor equation (1990).
 * men: 10 x kg + 6.25 x cm - 5 x age + 5; women: same but - 161 instead of + 5.
 */
export function bmrMifflin(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === "male" ? base + 5 : base - 161;
}

/** Daily calorie burn (TDEE, "maintenance"): resting burn times the activity multiplier. */
export function tdee(bmr: number, activity: Activity): number {
  return bmr * ACTIVITY[activity].factor;
}

/** Which speeds the app offers for a goal (empty for "maintain"). */
export function rateOptions(goal: Goal): readonly number[] {
  if (goal === "lose") return RULES.loseRates;
  if (goal === "gain") return RULES.gainRates;
  return [];
}

/**
 * Checks the body numbers before we calculate anything.
 * Returns a list of problems in plain words; an empty list means everything is fine.
 */
export function validateBody(input: Pick<BodyInput, "age" | "heightCm" | "weightKg">): string[] {
  const problems: string[] = [];
  const { age, heightCm, weightKg } = input;
  if (!Number.isFinite(age) || age < RULES.minAge) {
    problems.push("This app is made for adults (18 or older). Children and teens need advice made for growing bodies.");
  } else if (age > RULES.maxAge) {
    problems.push("Please check your age: the app works for ages 18 to 90.");
  }
  if (!Number.isFinite(heightCm) || heightCm < 120 || heightCm > 230) {
    problems.push("Height should be between 120 and 230 cm (3 ft 11 in to 7 ft 7 in).");
  }
  if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 300) {
    problems.push("Weight should be between 30 and 300 kg (66 to 661 lb).");
  }
  return problems;
}

/** Rounds calories to the nearest 10: "1,850 kcal" is honest, "1,847 kcal" is fake precision. */
function roundKcal(kcal: number): number {
  return Math.round(kcal / 10) * 10;
}

/** Formats kcal for notes, e.g. 1200 -> "1,200". */
function fmt(n: number): string {
  return Math.round(n).toLocaleString("en-GB");
}

/** Carbs = the calories left after protein, fat and fibre, in grams (never below 0). */
function carbsFromRest(kcal: number, protein: number, fat: number, fiber: number): number {
  const k = RULES.kcalPerGram;
  return Math.max(0, (kcal - protein * k.protein - fat * k.fat - fiber * k.fiber) / k.carbs);
}

/** What checkOverrides found: hard errors (can not save) and warnings (can save, but think about it). */
export interface OverrideCheck {
  errors: string[];
  warnings: string[];
}

/**
 * Checks your own targets. Errors are hard limits (the safe calorie floor, typing mistakes, carbs below 0).
 * Warnings are outside the usual ranges but allowed, because they are your numbers.
 * `t` (the current targets) gives the context: suggestions, maintenance, and the weight used for protein per kg.
 * `sex` picks the calorie floor.
 */
export function checkOverrides(o: TargetOverrides, t: Targets, sex: Sex): OverrideCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const floor = RULES.kcalFloor[sex];
  const kcal = o.kcal ?? t.suggested.kcal;
  const protein = o.protein ?? t.suggested.protein;
  const fiber = o.fiber ?? t.suggested.fiber;
  const fat = o.fat ?? t.suggested.fat;
  const L = RULES.overrideLimits;

  if (o.kcal !== null) {
    if (o.kcal < floor) errors.push(`Calories can not go under ${fmt(floor)} kcal a day without a doctor (safe minimum).`);
    else if (o.kcal > RULES.kcalMax) errors.push(`More than ${fmt(RULES.kcalMax)} kcal looks like a typing mistake.`);
    else if (o.kcal < t.tdee - 1000) warnings.push("That is more than 1,000 kcal under your maintenance: faster than 1 kg a week.");
    else if (o.kcal > t.tdee + 500) warnings.push("That is more than 500 kcal over your maintenance: most of the gain will be fat.");
  }
  if (o.protein !== null) {
    if (o.protein < L.protein[0] || o.protein > L.protein[1]) errors.push(`Protein should be between ${L.protein[0]} and ${L.protein[1]} g.`);
    else {
      const perKg = o.protein / t.proteinRefWeightKg;
      if (perKg < RULES.proteinPerKgMinimum) warnings.push(`Under 0.83 g per kg (${perKg.toFixed(2)}): below the adult minimum.`);
      if (perKg > RULES.proteinPerKgHigh) warnings.push(`Over 2.2 g per kg (${perKg.toFixed(1)}): more than most studies use.`);
    }
  }
  if (o.fat !== null) {
    if (o.fat < L.fat[0] || o.fat > L.fat[1]) errors.push(`Fat should be between ${L.fat[0]} and ${L.fat[1]} g.`);
  }
  if (o.fiber !== null) {
    if (o.fiber < L.fiber[0] || o.fiber > L.fiber[1]) errors.push(`Fibre should be between ${L.fiber[0]} and ${L.fiber[1]} g.`);
    else if (o.fiber < RULES.fiberLowWarn) warnings.push("Under 25 g of fibre: WHO and EFSA say at least 25 g a day.");
    else if (o.fiber > RULES.fiberHighWarn) warnings.push("Over 60 g of fibre: raise it slowly and drink more water, or your stomach will complain.");
  }
  if (errors.length === 0) {
    const fatShare = (fat * RULES.kcalPerGram.fat) / kcal;
    if (fatShare < RULES.fatMinShareOfKcal - 0.005 || fatShare > RULES.fatMaxShareOfKcal + 0.005) {
      warnings.push(`Fat is ${Math.round(fatShare * 100)}% of calories; the usual range is 20 to 35%.`);
    }
    if ((protein * RULES.kcalPerGram.protein) / kcal > RULES.proteinMaxShareOfKcal + 0.005) {
      warnings.push("Protein is more than 35% of your calories.");
    }
    const k = RULES.kcalPerGram;
    const rest = kcal - protein * k.protein - fat * k.fat - fiber * k.fiber;
    if (rest < 0) errors.push("Protein, fat and fibre already use more calories than your target. Lower one of them.");
    else if (rest / k.carbs < RULES.carbMinGrams) warnings.push(`Carbs come out at ${Math.round(rest / k.carbs)} g, under the 130 g a day minimum.`);
  }
  return { errors, warnings };
}

/**
 * The main calculator: body numbers in, daily targets out.
 * Order: BMI -> burn -> suggested calories (safety rules) -> suggested protein, fat, fibre, carbs
 * -> your own numbers on top (if any).
 * Call validateBody first; this function assumes the numbers are in range.
 */
export function computeTargets(input: BodyInput): Targets {
  const { sex, age, heightCm, weightKg, activity, overrides } = input;
  const notes: TargetNote[] = [];

  // 1. Body: BMI and healthy range
  const bmiValue = bmi(weightKg, heightCm);
  const category = bmiCategory(bmiValue);
  const { minKg, maxKg } = healthyWeightRange(heightCm);
  // the group decides, not the kg: between BMI 24.9 and 25 you are still healthy, so there is no gap
  const healthyGapKg = bmiValue >= RULES.bmi.overweightFrom ? weightKg - maxKg : category === "underweight" ? weightKg - minKg : 0;
  if (age > RULES.formulaTestedMaxAge) {
    notes.push({ level: "info", text: "The calorie formula was tested on people up to 78, so treat it as a rough guide." });
  }

  // 2. Burn
  const bmrValue = bmrMifflin(sex, weightKg, heightCm, age);
  const tdeeValue = input.measuredBurn ?? tdee(bmrValue, activity);

  // 3. Suggested calories, with the safety rules
  const requestedGoal = input.goal;
  let goal: Goal = requestedGoal;
  if (goal === "lose" && weightKg <= minKg) {
    goal = "maintain";
    notes.push({
      level: "block",
      text: "Losing weight would take you below the healthy range, so the app keeps your weight steady instead.",
    });
  }

  let kcal = tdeeValue;
  let rate = 0;
  const floor = RULES.kcalFloor[sex];
  if (goal === "lose") {
    const maxRateByWeight = weightKg * RULES.maxLossShareOfWeightPerWeek;
    rate = Math.min(Math.max(input.rateKgPerWeek, 0), Math.max(...RULES.loseRates));
    if (rate > maxRateByWeight) {
      rate = maxRateByWeight;
      notes.push({
        level: "info",
        text: `Speed capped at 1% of your weight per week (${rate.toFixed(2)} kg) to protect your muscle.`,
      });
    }
    kcal = tdeeValue - (rate * RULES.kcalPerKgBodyWeight) / 7;
    if (tdeeValue <= floor) {
      // Burn is already at the safe minimum: eating less would go below it.
      goal = "maintain";
      kcal = tdeeValue;
      rate = 0;
      notes.push({
        level: "block",
        text: `Your daily burn is already close to the safe minimum of ${fmt(floor)} kcal, so the app will not cut calories. More daily movement is the safer way; a doctor or dietitian can help.`,
      });
    } else if (kcal < floor) {
      kcal = floor;
      rate = ((tdeeValue - floor) * 7) / RULES.kcalPerKgBodyWeight;
      notes.push({
        level: "info",
        text: `The safe minimum of ${fmt(floor)} kcal a day slows this to about ${rate.toFixed(2)} kg per week.`,
      });
    }
  } else if (goal === "gain") {
    rate = Math.min(Math.max(input.rateKgPerWeek, 0), Math.max(...RULES.gainRates));
    kcal = tdeeValue + rate * RULES.gainSurplusPerKgPerWeek;
    if (bmiValue >= RULES.bmi.overweightFrom) {
      notes.push({
        level: "warn",
        text: "Your BMI is above the healthy range. Gaining weight is only a good idea if a coach or doctor suggested it (for example to build muscle).",
      });
    }
  }
  kcal = roundKcal(kcal);
  if (goal === "lose" && kcal < floor) kcal = floor; // rounding must not break the floor

  // 4. Suggested protein: per kg of your weight, but never more than the top of your healthy range
  const refWeight = Math.min(weightKg, maxKg);
  let protein = refWeight * RULES.proteinPerKgDefault[goal];
  const proteinCap = (kcal * RULES.proteinMaxShareOfKcal) / RULES.kcalPerGram.protein;
  if (protein > proteinCap) {
    protein = proteinCap;
    notes.push({ level: "info", text: "Protein is capped at 35% of your calories." });
  }

  // 5. Suggested fibre and fat; carbs get the rest.
  //    On small calorie targets carbs could drop under 130 g; then fat goes down (to 20% at the lowest).
  const fiber = Math.max(RULES.fiberMinGrams, (RULES.fiberPer1000Kcal * kcal) / 1000);
  const kcalForFatAndCarbs = kcal - protein * RULES.kcalPerGram.protein - fiber * RULES.kcalPerGram.fiber;
  const carbKcalNeeded = RULES.carbMinGrams * RULES.kcalPerGram.carbs;
  let fatShare: number = RULES.fatShareOfKcal;
  if (kcalForFatAndCarbs - kcal * fatShare < carbKcalNeeded) {
    const shareThatFits = (kcalForFatAndCarbs - carbKcalNeeded) / kcal;
    fatShare = Math.max(RULES.fatMinShareOfKcal, shareThatFits);
    notes.push({
      level: "info",
      text: `Fat is set to ${Math.round(fatShare * 100)}% of calories (instead of 30%) to leave room for carbs.`,
    });
  }
  const fat = (kcal * fatShare) / RULES.kcalPerGram.fat;
  const suggested: MacroSet = {
    kcal,
    protein: Math.round(protein),
    fat: Math.round(fat),
    fiber: Math.round(fiber),
    carbs: Math.round(carbsFromRest(kcal, protein, fat, fiber)),
  };

  // 6. Your own numbers on top. The calorie floor still applies (checkOverrides stops lower values
  //    from being saved; this line is a second safety net).
  const custom = (Object.keys(overrides) as (keyof TargetOverrides)[]).filter((k) => overrides[k] !== null);
  const finalKcal = overrides.kcal !== null ? Math.max(overrides.kcal, floor) : suggested.kcal;
  // (the unrounded suggestions are used here, so the numbers still add up exactly)
  const finalProtein = overrides.protein ?? protein;
  const finalFat = overrides.fat ?? fat;
  const finalFiber = overrides.fiber ?? fiber;
  const finalCarbs = Math.round(carbsFromRest(finalKcal, finalProtein, finalFat, finalFiber));
  const dailyChangeKcal = Math.round(finalKcal - tdeeValue);
  if (overrides.kcal !== null) {
    // with your own calories, the speed follows from the difference to maintenance
    rate = (Math.abs(dailyChangeKcal) * 7) / RULES.kcalPerKgBodyWeight;
    if (goal === "lose" && dailyChangeKcal >= 0) {
      notes.push({ level: "warn", text: "Your calorie target is not under your maintenance, so you will not lose weight." });
    }
  }
  if (finalCarbs < RULES.carbMinGrams - 0.5) {
    notes.push({ level: "warn", text: "Carbs come out below 130 g a day. Consider less protein or fat." });
  }

  // 7. Where you could aim: the nearest edge of the healthy range, and how long that takes
  let goalWeightKg: number | null = null;
  if (healthyGapKg > 0) goalWeightKg = maxKg;
  else if (healthyGapKg < 0) goalWeightKg = minKg;
  let weeksToGoal: number | null = null;
  if (goalWeightKg !== null && rate > 0) {
    const movingTowardGoal =
      (dailyChangeKcal < 0 && goalWeightKg < weightKg) || (dailyChangeKcal > 0 && goalWeightKg > weightKg);
    if (movingTowardGoal) weeksToGoal = Math.ceil(Math.abs(weightKg - goalWeightKg) / rate);
  }

  return {
    age,
    bmi: bmiValue,
    bmiCategory: category,
    healthyMinKg: minKg,
    healthyMaxKg: maxKg,
    healthyGapKg,
    bmr: bmrValue,
    tdee: tdeeValue,
    requestedGoal,
    goal,
    rateKgPerWeek: rate,
    dailyChangeKcal,
    kcal: finalKcal,
    protein: Math.round(finalProtein),
    fat: Math.round(finalFat),
    fiber: Math.round(finalFiber),
    carbs: finalCarbs,
    proteinPerKg: finalProtein / refWeight,
    proteinRefWeightKg: refWeight,
    satFatMax: Math.round((finalKcal * RULES.satFatMaxShareOfKcal) / RULES.kcalPerGram.fat),
    saltMax: RULES.saltMaxGrams,
    goalWeightKg,
    weeksToGoal,
    suggested,
    custom,
    notes,
  };
}
