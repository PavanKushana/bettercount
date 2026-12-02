/**
 * Rulers.tsx - the plate ruler for age, weight and waist, in the person's units. The app always keeps years, kg and cm.
 */
import { formatWeight, kgToLb, lbToKg, type HeightUnit, type WeightUnit } from "../lib/units";
import { WAIST } from "../lib/waist";
import { PlateRuler } from "../components/PlateRuler";

const CM_PER_INCH = 2.54;

export function AgeRuler({ age, onChange }: { age: number | null; onChange: (age: number) => void }) {
  return (
    <PlateRuler
      label="Age ruler" value={age !== null && age >= 18 ? age : null} start={27} min={18} max={100} step={1} bigEvery={10} empty="Drag me"
      text={(v) => `${v} years`} mark={(v) => String(v)} onChange={onChange}
    />
  );
}

export function WeightRuler({ kg, unit, onChange }: { kg: number | null; unit: WeightUnit; onChange: (kg: number) => void }) {
  if (unit === "kg") {
    return (
      <PlateRuler
        label="Weight ruler" value={kg} start={70} min={35} max={220} step={0.5} bigEvery={10} empty="Drag me"
        text={(v) => formatWeight(v, "kg")} mark={(v) => String(v)} onChange={onChange}
      />
    );
  }
  return (
    <PlateRuler
      label="Weight ruler" value={kg === null ? null : Math.round(kgToLb(kg))} start={154} min={77} max={485} step={1} bigEvery={10} empty="Drag me"
      text={(v) => formatWeight(lbToKg(v), unit)} mark={(v) => String(v)} onChange={(v) => onChange(lbToKg(v))}
    />
  );
}

/** A waist in the person's unit: "84 cm" or "33 in". */
export function waistText(cm: number, unit: HeightUnit): string {
  return unit === "ftin" ? `${Math.round((cm / CM_PER_INCH) * 10) / 10} in` : `${Math.round(cm * 10) / 10} cm`;
}

export function WaistRuler({ cm, unit, onChange }: { cm: number | null; unit: HeightUnit; onChange: (cm: number) => void }) {
  if (unit === "ftin") {
    return (
      <PlateRuler
        label="Waist ruler" value={cm === null ? null : Math.round((cm / CM_PER_INCH) * 2) / 2} start={33} min={Math.ceil(WAIST.minCm / CM_PER_INCH)} max={Math.floor(WAIST.maxCm / CM_PER_INCH)}
        step={0.5} bigEvery={10} empty="Drag me" text={(v) => `${v} in`} mark={(v) => String(v)} onChange={(v) => onChange(Math.round(v * CM_PER_INCH * 10) / 10)}
      />
    );
  }
  return (
    <PlateRuler
      label="Waist ruler" value={cm} start={84} min={WAIST.minCm} max={WAIST.maxCm} step={0.5} bigEvery={10} empty="Drag me"
      text={(v) => `${v} cm`} mark={(v) => String(v)} onChange={onChange}
    />
  );
}
