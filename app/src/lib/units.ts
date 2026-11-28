/**
 * units.ts - metric and imperial units.
 *
 * Inside the app everything is ALWAYS stored in centimetres and kilograms, so all the maths stays the same.
 * Only the screens convert, using the units the person picked:
 *   height: cm, or feet + inches          weight: kg, pounds (lb), or stone + pounds (UK)
 */
export type HeightUnit = "cm" | "ftin";
export type WeightUnit = "kg" | "lb" | "stlb";

const CM_PER_INCH = 2.54;
const KG_PER_LB = 0.45359237; // exact, by international definition
const LB_PER_STONE = 14;

/** 175 cm -> { feet: 5, inches: 9 } (inches rounded to whole numbers). */
export function cmToFtIn(cm: number): { feet: number; inches: number } {
  const totalInches = Math.round(cm / CM_PER_INCH);
  return { feet: Math.floor(totalInches / 12), inches: totalInches % 12 };
}

/** 5 ft 9 in -> 175.3 cm. */
export function ftInToCm(feet: number, inches: number): number {
  return (feet * 12 + inches) * CM_PER_INCH;
}

/** kg -> pounds. */
export function kgToLb(kg: number): number {
  return kg / KG_PER_LB;
}

/** pounds -> kg. */
export function lbToKg(lb: number): number {
  return lb * KG_PER_LB;
}

/** 78 kg -> { stone: 12, pounds: 4 } (pounds rounded to whole numbers). */
export function kgToStLb(kg: number): { stone: number; pounds: number } {
  const totalLb = Math.round(kgToLb(kg));
  return { stone: Math.floor(totalLb / LB_PER_STONE), pounds: totalLb % LB_PER_STONE };
}

/** 12 st 4 lb -> kg. */
export function stLbToKg(stone: number, pounds: number): number {
  return lbToKg(stone * LB_PER_STONE + pounds);
}

/** A height for the screen: "175 cm" or "5 ft 9 in". */
export function formatHeight(cm: number, unit: HeightUnit): string {
  if (unit === "cm") return `${Math.round(cm)} cm`;
  const { feet, inches } = cmToFtIn(cm);
  return `${feet} ft ${inches} in`;
}

/** A weight for the screen: "77.6 kg", "171.1 lb" or "12 st 4 lb". */
export function formatWeight(kg: number, unit: WeightUnit): string {
  if (unit === "lb") return `${(Math.round(kgToLb(kg) * 10) / 10).toFixed(1)} lb`;
  if (unit === "stlb") {
    const { stone, pounds } = kgToStLb(kg);
    return `${stone} st ${pounds} lb`;
  }
  return `${(Math.round(kg * 10) / 10).toFixed(1)} kg`;
}

/** A weight CHANGE, like "1.7 kg" or "3.7 lb" (stone users see pounds: small changes in stone are unreadable). */
export function formatWeightChange(kg: number, unit: WeightUnit): string {
  // up to 2 decimals without trailing zeros, so 0.25 kg stays "0.25" and 0.5 stays "0.5"
  if (unit === "kg") return `${Math.round(kg * 100) / 100} kg`;
  return `${Math.round(kgToLb(kg) * 10) / 10} lb`;
}

/** A speed like "0.5 kg a week" or "1.1 lb a week". */
export function formatRate(kgPerWeek: number, unit: WeightUnit): string {
  return `${formatWeightChange(kgPerWeek, unit)} a week`;
}
