/**
 * micros.ts - the four vitamins and minerals the app tracks (iron, calcium, vitamin B12, vitamin D):
 * your daily reference values, adding food and supplements together, and the upper-limit warnings.
 *
 * Why these four: they are the ones people are most often short of, especially on a mostly vegetarian
 * diet (B12 is almost only in animal food, iron from plants is absorbed less well, vitamin D comes mostly
 * from the sun, and calcium is mainly in milk products).
 *
 * Every number in MICRO_RULES has its source next to it. Reference values are from the German Nutrition
 * Society (DGE), because the app is made for Germany first. Upper limits are from the European Food
 * Safety Authority (EFSA).
 *
 * Like targets.ts, these are "pure" functions (no database, no screen), so they are easy to test
 * (see micros.test.ts).
 */
import { ageFromBirthYear } from "./targets";
import type { Micros, Nutrients, Sex, Supplement, SupplementLog } from "./types";

export type MicroKey = keyof Micros;

/** The order the four are shown in, everywhere. */
export const MICRO_KEYS: MicroKey[] = ["iron", "calcium", "b12", "vitD"];

/** All the numbers in one place. Change a number here and the whole app follows. */
export const MICRO_RULES = {
  // DGE recommended intake (2023 derivation): men 11 mg; women 16 mg before menopause, 14 mg after.
  // The app can not know about menopause, so it uses the age where DGE's table changes groups (51).
  iron: { men: 11, womenBefore51: 16, womenFrom51: 14, max: 40 }, // max = EFSA 2024 "safe level of intake"
  calcium: { adults: 1000, max: 2500 }, // DGE 2013 (adults 19+); max = EFSA 2012 upper limit (UL)
  b12: { adults: 4, max: null }, // DGE 2018 (adults); EFSA/SCF: no upper limit, no defined adverse effects
  vitD: { withoutSun: 20, max: 100 }, // DGE 2012, only when the skin makes none; max = EFSA 2023 UL
  iuPerMicrogram: 40, // vitamin D: 1 µg = 40 IU (international units)
} as const;

/** Names and units for the screen. */
export const MICRO_INFO: Record<MicroKey, { label: string; unit: "mg" | "µg" }> = {
  iron: { label: "Iron", unit: "mg" },
  calcium: { label: "Calcium", unit: "mg" },
  b12: { label: "Vitamin B12", unit: "µg" },
  vitD: { label: "Vitamin D", unit: "µg" },
};

/** One vitamin or mineral's daily numbers: the reference to reach, and the upper limit (null = none). */
export interface MicroTarget {
  reference: number;
  max: number | null;
}

export type MicroTargets = Record<MicroKey, MicroTarget>;

/** Daily reference values for an adult of this sex and age (the app is for adults only). */
export function microTargets(sex: Sex, age: number): MicroTargets {
  const r = MICRO_RULES;
  const iron = sex === "male" ? r.iron.men : age < 51 ? r.iron.womenBefore51 : r.iron.womenFrom51;
  return {
    iron: { reference: iron, max: r.iron.max },
    calcium: { reference: r.calcium.adults, max: r.calcium.max },
    b12: { reference: r.b12.adults, max: r.b12.max },
    vitD: { reference: r.vitD.withoutSun, max: r.vitD.max },
  };
}

/** Same as microTargets, straight from the saved birth year. */
export function microTargetsForProfile(p: { sex: Sex; birthYear: number }, today: Date = new Date()): MicroTargets {
  return microTargets(p.sex, ageFromBirthYear(p.birthYear, today));
}

/** All zero: the starting point when adding up, and what a new supplement contains. */
export function emptyMicros(): Micros {
  return { iron: 0, calcium: 0, b12: 0, vitD: 0 };
}

/** The four values out of a nutrients object. "Not known" counts as 0 (the screen says "about"). */
export function microsOf(n: Nutrients): Micros {
  return { iron: n.iron ?? 0, calcium: n.calcium ?? 0, b12: n.b12 ?? 0, vitD: n.vitD ?? 0 };
}

/** Adds two sets. */
export function addMicros(a: Micros, b: Micros): Micros {
  return { iron: a.iron + b.iron, calcium: a.calcium + b.calcium, b12: a.b12 + b.b12, vitD: a.vitD + b.vitD };
}

/** Adds a list (all supplements of a day, or a whole week). */
export function sumMicros(list: Micros[]): Micros {
  return list.reduce(addMicros, emptyMicros());
}

/** Multiplies every value (for example 2 doses of a supplement). */
export function scaleMicros(m: Micros, factor: number): Micros {
  return { iron: m.iron * factor, calcium: m.calcium * factor, b12: m.b12 * factor, vitD: m.vitD * factor };
}

/**
 * Rounds for storing: calcium to whole mg, the rest to 2 decimals.
 * Small numbers matter here: B12 tablets range from about 1 µg to 1000 µg per tablet.
 */
export function roundMicros(m: Micros): Micros {
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return { iron: r2(m.iron), calcium: Math.round(m.calcium), b12: r2(m.b12), vitD: r2(m.vitD) };
}

/** The snapshot saved when you take a supplement: what `doses` doses give. */
export function supplementMicros(s: Supplement, doses: number): Micros {
  return roundMicros(scaleMicros(s.perDose, doses));
}

/** Vitamin D packs often say IU (international units). 1000 IU = 25 µg. */
export function iuToMicrograms(iu: number): number {
  return iu / MICRO_RULES.iuPerMicrogram;
}

/** The other way: 25 µg = 1000 IU. */
export function microgramsToIu(ug: number): number {
  return ug * MICRO_RULES.iuPerMicrogram;
}

/** Does this logged item have vitamin numbers? (No for foods without them, like packs that list none.) */
export function hasMicroData(n: Nutrients): boolean {
  return MICRO_KEYS.some((k) => n[k] !== undefined && n[k] !== null);
}

/** A day's vitamins and minerals: from food, from supplements, and both together. */
export interface DayMicros {
  food: Micros;
  supplements: Micros;
  total: Micros;
}

/** Adds up one day: food entries' nutrients plus the supplements taken. */
export function dayMicros(foodNutrients: Nutrients[], supplementLogs: SupplementLog[]): DayMicros {
  const food = sumMicros(foodNutrients.map(microsOf));
  const supplements = sumMicros(supplementLogs.map((l) => l.micros));
  return { food, supplements, total: addMicros(food, supplements) };
}

/** One upper-limit warning, with the words ready for the screen. */
export interface MicroWarning {
  key: MicroKey;
  text: string;
}

/** Just the number, with a sensible number of decimals: "0.45" (under 1), "8.2" (under 100), "1,000". */
export function fmtMicroNumber(value: number): string {
  const shown = value >= 100 ? Math.round(value) : value >= 1 ? Math.round(value * 10) / 10 : Math.round(value * 100) / 100;
  return shown.toLocaleString("en-GB");
}

/** The number with its unit: "0.45 µg", "8.2 mg", "1,000 mg". */
export function fmtMicro(value: number, key: MicroKey): string {
  return `${fmtMicroNumber(value)} ${MICRO_INFO[key].unit}`;
}

/**
 * Warnings when a day goes over an upper limit. Food alone almost never gets there; supplements can.
 * So the text says how much came from supplements. Iron's 40 mg is a "safe level", not a hard limit:
 * EFSA says going over it does not have to be harmful, but there is no proof it is safe either.
 */
export function upperLimitWarnings(day: DayMicros, targets: MicroTargets): MicroWarning[] {
  const out: MicroWarning[] = [];
  for (const key of MICRO_KEYS) {
    const max = targets[key].max;
    if (max === null || day.total[key] <= max) continue;
    const { label } = MICRO_INFO[key];
    const kind = key === "iron" ? "safe level" : "upper limit";
    const fromSupps = day.supplements[key] > 0 ? ` ${fmtMicro(day.supplements[key], key)} of it is from supplements.` : "";
    out.push({
      key,
      text: `${label}: ${fmtMicro(day.total[key], key)} today, over the ${kind} of ${fmtMicro(max, key)} a day (EFSA).${fromSupps} Check the dose with a doctor or pharmacist.`,
    });
  }
  return out;
}

/**
 * Checks a supplement before saving: a name, a dose label, no negative numbers, at least one of the four,
 * and a warning when the usual daily doses ALONE go over an upper limit.
 */
export function checkSupplement(
  s: { name: string; doseLabel: string; perDose: Micros; usualDoses: number },
  targets: MicroTargets,
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!s.name.trim()) errors.push("Give the supplement a name.");
  if (!s.doseLabel.trim()) errors.push('Say what one dose is, for example "1 tablet".');
  if (!(s.usualDoses > 0)) errors.push("Doses a day must be more than 0.");
  if (MICRO_KEYS.some((k) => s.perDose[k] < 0)) errors.push("Amounts can not be negative.");
  if (errors.length === 0 && MICRO_KEYS.every((k) => s.perDose[k] === 0)) {
    errors.push("Type at least one amount (iron, calcium, B12 or vitamin D) from the pack.");
  }
  if (errors.length === 0) {
    const daily = scaleMicros(s.perDose, s.usualDoses);
    for (const key of MICRO_KEYS) {
      const max = targets[key].max;
      if (max !== null && daily[key] > max) {
        warnings.push(
          `${MICRO_INFO[key].label}: ${fmtMicro(daily[key], key)} a day from this supplement alone is over the ${key === "iron" ? "safe level" : "upper limit"} of ${fmtMicro(max, key)} (EFSA). Only take that much if a doctor told you to.`,
        );
      }
    }
  }
  return { errors, warnings };
}
