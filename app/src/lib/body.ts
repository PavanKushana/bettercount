/**
 * body.ts - the body report: what each check is, its result on a scale, what that means and what to do next.
 *
 * Rules for this file:
 *  - every formula and every cut-off has a source in sources.ts (the app shows the link)
 *  - every piece of advice names its source; advice that is our own rule says so ("App rule")
 *  - nothing here diagnoses anything, and results that belong to a doctor say so first
 * Pure functions (no screen, no database), so every sentence can be tested. See body.test.ts.
 */
import { fmtInt } from "./format";
import type { SourceId } from "./sources";
import { ACTIVITY, RULES, bmi, bmiCategory, bmrMifflin, formatBmi, healthyWeightRange, tdee, type BmiCategory } from "./targets";
import type { Activity, Sex } from "./types";
import { formatHeight, formatWeight, formatWeightChange, type HeightUnit, type WeightUnit } from "./units";
import { WAIST, fmtRatio, waistGroup, waistRatio, type WaistGroup } from "./waist";

export type CheckId = "bmi" | "waist" | "rest" | "daily" | "fat";

/** What we know about a person. null = not asked yet. */
export interface BodyFacts {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: Activity | null;
  waistCm: number | null; // halfway between ribs and hips (waist check)
  fatWaistCm: number | null; // at the navel (men) or the narrowest place (women): the body fat method measures elsewhere
  neckCm: number | null;
  hipCm: number | null;
  measuredBurn: number | null; // kcal a day, from the weekly check-in
  heightUnit: HeightUnit;
  weightUnit: WeightUnit;
}

/** The short text on a check's card: what it is and why anyone would want it. */
export interface CheckInfo {
  id: CheckId;
  title: string;
  question: string; // the one-line question it answers
  what: string; // "what is this?", short
  needs: string; // what it asks for, in words
}

export const CHECKS: CheckInfo[] = [
  {
    id: "bmi",
    title: "BMI",
    question: "Does my weight fit my height?",
    what: "BMI (body mass index) compares your weight with your height. Doctors use it all over the world as a first quick look. It can not see muscle, fat or where the fat sits, so it is a start and not the whole story.",
    needs: "height and weight",
  },
  {
    id: "waist",
    title: "Waist check",
    question: "Where does my body keep its fat?",
    what: "Your waist divided by your height. Fat around the belly matters more for health than fat elsewhere, and BMI can not see it. The rule is easy to remember: keep your waist under half your height.",
    needs: "a tape measure",
  },
  {
    id: "rest",
    title: "Calories at rest",
    question: "What does my body use doing nothing?",
    what: "The energy your body needs for a whole day of lying still: heart, brain, breathing, keeping warm. It is the base of every calorie plan. It is also called BMR or resting burn.",
    needs: "sex, age, height and weight",
  },
  {
    id: "daily",
    title: "Calories per day",
    question: "What keeps my weight the same?",
    what: "Your calories at rest plus everything you do in a day. Eat about this much and your weight stays. Eat less and it goes down, eat more and it goes up.",
    needs: "how active you are",
  },
  {
    id: "fat",
    title: "Body fat",
    question: "How much of me is fat?",
    what: "An estimate of the share of your weight that is fat, from a few tape measurements (a method the US Navy developed). Useful to follow over months, not to compare with other people.",
    needs: "a tape measure",
  },
];

export function checkInfo(id: CheckId): CheckInfo {
  return CHECKS.find((c) => c.id === id)!;
}

/** Colour family of a result. Screens always show words too, never colour alone. */
export type Tone = "low" | "good" | "mid" | "high" | "plain";

export interface Zone {
  to: number; // where this zone ends on the scale
  label: string;
  range: string;
  tone: Tone;
}

export interface Scale {
  from: number;
  zones: Zone[]; // in order; the last one's "to" is the end of the scale
  value: number;
  marker: string; // what the "You" marker says
  band?: [number, number]; // how far off the value can be
}

export interface Advice {
  text: string;
  sources: SourceId[]; // empty = a rule of this app
}

export interface CheckResult {
  id: CheckId;
  value: string; // "25.5"
  unit: string; // "BMI", "kcal a day"
  headline: string; // "Overweight"
  tone: Tone;
  scale: Scale | null;
  meaning: string[]; // what the number says, in plain words
  advice: Advice[]; // what to do next, most important first
  working: string[]; // the sum, step by step
  limits: string; // what this number can not tell you
  sources: SourceId[];
}

// ---------- does a check have everything it needs? ----------

/** Which answers are still missing for a check. Empty = it can be calculated. */
export function missingFor(id: CheckId, f: BodyFacts): ("waist" | "activity" | "fatWaist" | "neck" | "hip")[] {
  if (id === "waist") return bmi(f.weightKg, f.heightCm) >= WAIST.bmiBelow || f.waistCm !== null ? [] : ["waist"];
  if (id === "daily") return f.activity === null ? ["activity"] : [];
  if (id === "fat") {
    const missing: ("fatWaist" | "neck" | "hip")[] = [];
    if (f.fatWaistCm === null) missing.push("fatWaist");
    if (f.neckCm === null) missing.push("neck");
    if (f.sex === "female" && f.hipCm === null) missing.push("hip");
    return missing;
  }
  return [];
}

/** The result of a check, or null while something is missing. */
export function runCheck(id: CheckId, f: BodyFacts): CheckResult | null {
  if (missingFor(id, f).length > 0) return null;
  switch (id) {
    case "bmi":
      return bmiResult(f);
    case "waist":
      return waistResult(f);
    case "rest":
      return restResult(f);
    case "daily":
      return dailyResult(f);
    case "fat":
      return fatResult(f);
  }
}

// ---------- shared words ----------

const MOVE: Advice = {
  text: "Move: 150 to 300 minutes a week that make you breathe a bit faster (like brisk walking), and train your muscles at least twice a week.",
  sources: ["whoMove"],
};
const PLANTS: Advice = {
  text: "Eat at least 400 g of fruit and vegetables and 25 g of fibre a day.",
  sources: ["whoDiet"],
};

/** Centimetres for the screen, or inches when the person uses feet. */
export function formatCm(cm: number, unit: HeightUnit): string {
  return unit === "ftin" ? `${(cm / 2.54).toFixed(1)} in` : `${Math.round(cm * 10) / 10} cm`;
}

// ---------- BMI ----------

export const BMI_WORDS: Record<BmiCategory, { label: string; tone: Tone }> = {
  underweight: { label: "Underweight", tone: "low" },
  healthy: { label: "Healthy range", tone: "good" },
  overweight: { label: "Overweight", tone: "mid" },
  obese1: { label: "Obesity, class 1", tone: "high" },
  obese2: { label: "Obesity, class 2", tone: "high" },
  obese3: { label: "Obesity, class 3", tone: "high" },
};

export const BMI_ZONES: Zone[] = [
  { to: RULES.bmi.healthyMin, label: "Under", range: "< 18.5", tone: "low" },
  { to: RULES.bmi.overweightFrom, label: "Healthy", range: "18.5 to < 25", tone: "good" },
  { to: RULES.bmi.obeseFrom, label: "Over", range: "25 to < 30", tone: "mid" },
  { to: 45, label: "Obesity", range: "30 +", tone: "high" },
];

/**
 * The first goal for someone above the healthy range: 5% of their weight (NHS: 5 to 10% already helps),
 * or just the way back to the range when that is shorter.
 */
export function firstGoalKg(weightKg: number, heightCm: number): number {
  const gap = weightKg - healthyWeightRange(heightCm).maxKg;
  return Math.round(Math.min(weightKg * 0.05, gap) * 10) / 10;
}

function bmiResult(f: BodyFacts): CheckResult {
  const value = bmi(f.weightKg, f.heightCm);
  const cat = bmiCategory(value);
  const { minKg, maxKg } = healthyWeightRange(f.heightCm);
  const w = (kg: number) => formatWeight(kg, f.weightUnit);
  const dw = (kg: number) => formatWeightChange(Math.round(kg * 10) / 10, f.weightUnit);
  const range = `For your height (${formatHeight(f.heightCm, f.heightUnit)}) the healthy range is ${w(minKg)} to ${w(maxKg)}.`;

  const meaning: string[] = [range];
  if (cat === "underweight") meaning.push(`You are ${dw(minKg - f.weightKg)} below it.`);
  else if (cat === "healthy") meaning.push("You are inside it.");
  else meaning.push(`You are ${dw(f.weightKg - maxKg)} above it.`);

  const advice: Advice[] = [];
  const older: Advice = { text: "You are 65 or older: please talk to a doctor before you try to lose weight.", sources: [] };
  const slowLoss: Advice = {
    text: "If you want to lose, go slowly: 0.5 to 1 kg a week, which is about 600 kcal less a day.",
    sources: ["nhsLose", "nhsCalories"],
  };
  if (cat === "underweight") {
    advice.push(
      { text: "Did you lose weight suddenly, or without trying? Then please see a doctor first.", sources: ["nhsGain"] },
      { text: "Gain slowly: about 300 to 500 kcal more a day, with smaller meals more often.", sources: ["nhsGain"] },
      { text: "Add protein to your meals: beans, pulses, fish, eggs or lean meat. Do not rely on sweets for the extra calories.", sources: ["nhsGain"] },
      { text: "This app will not make you a plan to lose weight.", sources: [] },
    );
  } else if (cat === "healthy") {
    advice.push({ text: "Your BMI gives no reason to lose or gain. Keeping it is a good goal.", sources: [] }, MOVE, PLANTS);
  } else if (cat === "overweight" || cat === "obese1") {
    if (cat === "obese1") advice.push({ text: "A doctor can help you lose weight in a safe way. It is worth asking.", sources: ["nhsLose"] });
    advice.push({ text: "Do the waist check next. BMI can not see muscle, your waist tells more.", sources: ["niceWaist"] });
    if (f.age >= 65) advice.push(older);
    const goal = firstGoalKg(f.weightKg, f.heightCm);
    if (goal >= 0.5) {
      advice.push({
        text: `A small first goal: ${dw(goal)}, down to ${w(f.weightKg - goal)}. ${goal >= f.weightKg * 0.05 - 0.06 ? "Losing 5 to 10% of your weight can already improve your health." : "That is the edge of your healthy range."}`,
        sources: goal >= f.weightKg * 0.05 - 0.06 ? ["nhsLose"] : ["cdcBmi"],
      });
    }
    advice.push(slowLoss, MOVE);
  } else {
    advice.push(
      { text: "Please talk to a doctor first. There are more ways to help you than an app can offer.", sources: ["nhsLose"] },
      { text: "Losing 5 to 10% of your weight can already improve your health. It does not have to be everything at once.", sources: ["nhsLose"] },
    );
    if (f.age >= 65) advice.push(older);
    advice.push(slowLoss, MOVE);
  }

  return {
    id: "bmi",
    value: formatBmi(value),
    unit: "BMI",
    headline: BMI_WORDS[cat].label,
    tone: BMI_WORDS[cat].tone,
    scale: { from: 15, zones: BMI_ZONES, value, marker: formatBmi(value) },
    meaning,
    advice,
    working: [
      "BMI = weight in kg / (height in m x height in m)",
      `${f.weightKg.toFixed(1)} / (${(f.heightCm / 100).toFixed(2)} x ${(f.heightCm / 100).toFixed(2)}) = ${value.toFixed(2)}`,
      `Healthy range in kg: 18.5 and 24.9 x ${(f.heightCm / 100).toFixed(2)} x ${(f.heightCm / 100).toFixed(2)} = ${minKg.toFixed(1)} to ${maxKg.toFixed(1)} kg`,
      "Groups: under 18.5 underweight, 18.5 to less than 25 healthy, 25 to less than 30 overweight, obesity from 30 (class 2 from 35, class 3 from 40).",
    ],
    limits: "For adults only. BMI can not tell muscle from fat, so very trained people can land in a higher group. Not for pregnancy.",
    sources: ["whoBmi", "cdcBmi"],
  };
}

// ---------- waist ----------

const WAIST_ZONES: Zone[] = [
  { to: WAIST.healthyFrom, label: "", range: "", tone: "plain" },
  { to: WAIST.increasedFrom, label: "Healthy", range: "0.4 to 0.49", tone: "good" },
  { to: WAIST.highFrom, label: "Increased", range: "0.5 to 0.59", tone: "mid" },
  { to: 0.75, label: "High", range: "0.6 or more", tone: "high" },
];
const WAIST_WORDS: Record<WaistGroup, { label: string; tone: Tone }> = {
  unlisted: { label: "Under 0.40", tone: "plain" },
  healthy: { label: "Healthy range", tone: "good" },
  increased: { label: "Increased", tone: "mid" },
  high: { label: "High", tone: "high" },
};

function waistResult(f: BodyFacts): CheckResult {
  const limits = "For adults with a BMI under 35. Not for pregnancy.";
  if (bmi(f.weightKg, f.heightCm) >= WAIST.bmiBelow) {
    return {
      id: "waist",
      value: "-",
      unit: "",
      headline: "Not used at your BMI",
      tone: "plain",
      scale: null,
      meaning: ["The waist check is meant for a BMI under 35. Above that it adds nothing new, so the app skips it."],
      advice: [{ text: "Talk to a doctor about your next step.", sources: ["nhsLose"] }],
      working: [],
      limits,
      sources: ["niceWaist"],
    };
  }
  const ratio = waistRatio(f.waistCm!, f.heightCm);
  const group = waistGroup(ratio);
  const cm = (x: number) => formatCm(x, f.heightUnit);
  const half = f.heightCm / 2;
  const meaning = [`Your waist is ${cm(f.waistCm!)}. Half your height is ${cm(half)}.`];
  const advice: Advice[] = [];
  if (group === "healthy") {
    meaning.push("Your waist is under half your height: that is where it should be.");
    advice.push({ text: "Keep your waist under half your height. Measure again in about 4 weeks.", sources: ["niceWaist"] }, MOVE);
  } else if (group === "unlisted") {
    meaning.push("The guideline has no group below 0.4, so the app does not judge it.");
    advice.push({ text: "If your BMI is under 18.5 too, look at the advice there.", sources: ["cdcBmi"] });
  } else {
    meaning.push(
      group === "increased"
        ? "Your waist is half your height or more. The guideline links this to increased health risks."
        : "The guideline links this range to further increased health risks.",
    );
    if (group === "high") advice.push({ text: "This is a good topic for your next doctor's visit.", sources: [] });
    if (f.age >= 65) advice.push({ text: "You are 65 or older: please talk to a doctor before you try to lose weight.", sources: [] });
    advice.push(
      { text: `Aim for a waist under ${cm(half)}. That is ${cm(f.waistCm! - half)} from here.`, sources: ["niceWaist"] },
      MOVE,
      { text: "You can not choose where fat goes first. A slow, steady loss is what helps the waist too.", sources: [] },
    );
  }
  return {
    id: "waist",
    value: fmtRatio(ratio),
    unit: "waist to height",
    headline: WAIST_WORDS[group].label,
    tone: WAIST_WORDS[group].tone,
    scale: { from: 0.35, zones: WAIST_ZONES, value: ratio, marker: fmtRatio(ratio) },
    meaning,
    advice,
    working: ["Ratio = waist / height (same unit)", `${f.waistCm!.toFixed(1)} / ${f.heightCm.toFixed(1)} = ${ratio.toFixed(3)}`],
    limits,
    sources: ["niceWaist"],
  };
}

// ---------- calories at rest ----------

function restResult(f: BodyFacts): CheckResult {
  const kcal = bmrMifflin(f.sex, f.weightKg, f.heightCm, f.age);
  return {
    id: "rest",
    value: fmtInt(kcal),
    unit: "kcal a day",
    headline: "Your base",
    tone: "plain",
    scale: null,
    meaning: [
      "This is what your body would use in a day of lying still.",
      `It is about ${fmtInt(kcal / 24)} kcal an hour, also while you sleep.`,
    ],
    advice: [
      {
        text: `Do not eat under ${fmtInt(RULES.kcalFloor[f.sex])} kcal a day without a health professional. Plans in this app never do.`,
        sources: ["harvard"],
      },
      { text: "Next: add what you do all day, and you get the calories that keep your weight.", sources: [] },
    ],
    working: [
      `10 x weight + 6.25 x height - 5 x age ${f.sex === "male" ? "+ 5 (men)" : "- 161 (women)"}`,
      `10 x ${f.weightKg.toFixed(1)} + 6.25 x ${f.heightCm.toFixed(1)} - 5 x ${f.age} ${f.sex === "male" ? "+ 5" : "- 161"} = ${fmtInt(kcal)} kcal`,
    ],
    limits: `An estimate: your real number can be 10% higher or lower, sometimes more.${f.age > RULES.formulaTestedMaxAge ? " The formula was tested up to age 78, so at your age it is a rough guide." : ""}`,
    sources: ["mifflin", "frankenfield"],
  };
}

// ---------- calories per day ----------

/** The official FAO/WHO/UNU range for each of the app's activity levels. */
export const FAO_RANGE: Record<Activity, [number, number]> = {
  sedentary: [1.4, 1.69],
  light: [1.4, 1.69],
  moderate: [1.7, 1.99],
  active: [1.7, 1.99],
  very_active: [2.0, 2.4],
};

function dailyResult(f: BodyFacts): CheckResult {
  const activity = f.activity!;
  const rest = bmrMifflin(f.sex, f.weightKg, f.heightCm, f.age);
  const formula = tdee(rest, activity);
  const kcal = f.measuredBurn ?? formula;
  const [lo, hi] = FAO_RANGE[activity];
  const factor = ACTIVITY[activity].factor;
  return {
    id: "daily",
    value: fmtInt(Math.round(kcal / 10) * 10),
    unit: "kcal a day",
    headline: f.measuredBurn ? "From your own log" : "Keeps your weight",
    tone: "plain",
    scale: null,
    meaning: f.measuredBurn
      ? ["This comes from what you ate and how your weight moved, so it fits you better than a formula.", `The formula alone says ${fmtInt(formula)} kcal.`]
      : [
          `Eat about this much and your weight stays the same (activity: ${ACTIVITY[activity].label.toLowerCase()}).`,
          `The FAO/WHO range for your activity is wider and higher: ${fmtInt(rest * lo)} to ${fmtInt(rest * hi)} kcal. The app uses ${factor}, the number most calorie apps use, so it starts lower. Your weight shows who is right.`,
        ],
    advice: [
      { text: "Weigh yourself for 2 to 3 weeks. If your weight moves although you eat this much, your real number is different.", sources: [] },
      { text: "Log your food, then the weekly check-in works out your real number for you.", sources: [] },
    ],
    working: [
      `Calories at rest x activity = ${fmtInt(rest)} x ${factor} = ${fmtInt(formula)} kcal`,
      `FAO/WHO range: ${fmtInt(rest)} x ${lo} to ${hi} = ${fmtInt(rest * lo)} to ${fmtInt(rest * hi)} kcal`,
      "The factors 1.2 to 1.9 are the ones most calorie apps use. They are not an official standard.",
    ],
    limits: "The activity part is the weakest number in this app: nobody knows their own activity exactly. Treat it as a starting point.",
    sources: ["mifflin", "faoPal"],
  };
}

// ---------- body fat ----------

export const FAT = { errorMen: 3.5, errorWomen: 4, min: 2, max: 65, tape: [15, 250] } as const;

/** Body fat in percent from tape measurements in cm, or null when the numbers do not fit together. */
export function bodyFatNavy(sex: Sex, heightCm: number, waistCm: number, neckCm: number, hipCm: number | null): number | null {
  const girth = sex === "male" ? waistCm - neckCm : waistCm + (hipCm ?? Number.NaN) - neckCm;
  if (!(girth > 0)) return null;
  const density =
    sex === "male"
      ? 1.0324 - 0.19077 * Math.log10(girth) + 0.15456 * Math.log10(heightCm)
      : 1.29579 - 0.35004 * Math.log10(girth) + 0.221 * Math.log10(heightCm);
  const pct = 495 / density - 450;
  return pct >= FAT.min && pct <= FAT.max ? pct : null;
}

function fatResult(f: BodyFacts): CheckResult {
  const pct = bodyFatNavy(f.sex, f.heightCm, f.fatWaistCm!, f.neckCm!, f.hipCm);
  const error = f.sex === "male" ? FAT.errorMen : FAT.errorWomen;
  const sources: SourceId[] = f.sex === "male" ? ["navyMen"] : ["navyWomen"];
  const limits =
    "There is no official WHO scale for body fat, so the app does not call it good or bad. " +
    (f.sex === "male"
      ? "In the study the method was typically off by about 3.5 points."
      : "The study for men found about 3.5 points of error; for women we count with 4, which is our own cautious choice.") +
    " It reads too low when body fat is high, and too high when it is low.";
  if (pct === null) {
    return {
      id: "fat", value: "-", unit: "", headline: "These numbers do not fit together", tone: "plain", scale: null,
      meaning: ["With these measurements the formula gives no sensible result. Please measure again."],
      advice: [{ text: "Keep the tape flat and level, not tight, and measure twice.", sources }], working: [], limits, sources,
    };
  }
  const fatKg = (f.weightKg * pct) / 100;
  const w = (kg: number) => formatWeight(kg, f.weightUnit);
  const low = Math.max(pct - error, 0);
  return {
    id: "fat",
    value: `${Math.round(pct)}`,
    unit: "% body fat",
    headline: `Most likely ${Math.round(low)} to ${Math.round(pct + error)}%`,
    tone: "plain",
    scale: {
      from: 0,
      zones: [10, 20, 30, 40, 50].map((to) => ({ to, label: `${to - 10} to ${to}%`, range: "", tone: "plain" as const })),
      value: pct,
      marker: `${Math.round(pct)}%`,
      band: [low, pct + error],
    },
    meaning: [`About ${w(fatKg)} of your ${w(f.weightKg)} is fat, the rest (${w(f.weightKg - fatKg)}) is muscle, bones, organs and water.`],
    advice: [
      { text: "Measure again in 4 to 8 weeks, at the same places. The direction tells more than the number.", sources: [] },
      { text: "To lose fat and keep muscle: enough protein, and train your muscles at least twice a week.", sources: ["issn", "whoMove"] },
    ],
    working: [
      f.sex === "male"
        ? "495 / (1.0324 - 0.19077 x log(waist - neck) + 0.15456 x log(height)) - 450"
        : "495 / (1.29579 - 0.35004 x log(waist + hip - neck) + 0.22100 x log(height)) - 450",
      f.sex === "male"
        ? `waist ${f.fatWaistCm!.toFixed(1)}, neck ${f.neckCm!.toFixed(1)}, height ${f.heightCm.toFixed(1)} cm = ${pct.toFixed(1)}%`
        : `waist ${f.fatWaistCm!.toFixed(1)}, hip ${f.hipCm!.toFixed(1)}, neck ${f.neckCm!.toFixed(1)}, height ${f.heightCm.toFixed(1)} cm = ${pct.toFixed(1)}%`,
    ],
    limits,
    sources,
  };
}

// ---------- the guided path ----------

/** Which check the guide offers next (null = all done, or none makes sense). */
export function nextCheck(done: CheckId[], f: BodyFacts): CheckId | null {
  const order: CheckId[] = ["bmi", "waist", "rest", "daily"]; // body fat is extra: only when picked
  return order.find((id) => !done.includes(id) && !(id === "waist" && bmi(f.weightKg, f.heightCm) >= WAIST.bmiBelow)) ?? null;
}

/** May the app offer to plan weight loss? Not when that would end under the healthy range. */
export function mayLose(f: Pick<BodyFacts, "weightKg" | "heightCm">): boolean {
  return f.weightKg > healthyWeightRange(f.heightCm).minKg;
}

/** The goal the result points to (from 65 on never "lose": that is for a doctor). People can always choose another one. */
export function suggestedGoal(f: Pick<BodyFacts, "weightKg" | "heightCm" | "age">): "lose" | "maintain" | "gain" {
  const cat = bmiCategory(bmi(f.weightKg, f.heightCm));
  if (cat === "underweight") return "gain";
  return cat === "healthy" || f.age >= 65 ? "maintain" : "lose";
}
