/**
 * ProfileFields.tsx - the "about you" and "your goal" form parts, used by the Welcome steps and by Me > Edit.
 *
 * A "draft" is the form while you type: numbers can still be empty (null).
 * Height and weight are always kept in cm and kg in the draft; the inputs below convert from and to
 * feet/inches, pounds or stone when the person picked those units.
 * Age is asked directly (easier) but kept as a birth year (stays right next year).
 */
import { useState } from "react";
import { ACTIVITY, ageFromBirthYear, birthYearFromAge, rateOptions, validateBody, type BodyInput } from "../lib/targets";
import { NO_OVERRIDES, type Activity, type Goal, type Profile, type Sex } from "../lib/types";
import { cmToFtIn, formatRate, ftInToCm, kgToLb, kgToStLb, lbToKg, stLbToKg, type HeightUnit, type WeightUnit } from "../lib/units";
import { unitsOf } from "../state/AppData";
import { Chips, NumberField, RadioCards, Segmented } from "../components/ui";

export interface ProfileDraft {
  sex: Sex;
  birthYear: number | null;
  heightCm: number | null;
  weightKg: number | null;
  heightUnit: HeightUnit;
  weightUnit: WeightUnit;
  activity: Activity;
  goal: Goal;
  rateKgPerWeek: number;
}

/** An empty form for the first start. */
export function emptyDraft(): ProfileDraft {
  return {
    sex: "male",
    birthYear: null,
    heightCm: null,
    weightKg: null,
    heightUnit: "cm",
    weightUnit: "kg",
    activity: "light",
    goal: "maintain",
    rateKgPerWeek: 0.5,
  };
}

/** The form filled with a saved profile (Me > Edit). */
export function draftFromProfile(p: Profile): ProfileDraft {
  const { sex, birthYear, heightCm, weightKg, activity, goal, rateKgPerWeek } = p;
  return { sex, birthYear, heightCm, weightKg, activity, goal, rateKgPerWeek, ...unitsOf(p) };
}

/** Problems with the "about you" part, keyed by field, for showing under each input. */
export function bodyErrors(d: ProfileDraft): { age?: string; heightCm?: string; weightKg?: string } {
  const errors: { age?: string; heightCm?: string; weightKg?: string } = {};
  if (d.birthYear === null) errors.age = "Type your age";
  if (d.heightCm === null) errors.heightCm = "Type your height";
  if (d.weightKg === null) errors.weightKg = "Type your weight";
  if (d.birthYear !== null && d.heightCm !== null && d.weightKg !== null) {
    const age = ageFromBirthYear(d.birthYear);
    for (const problem of validateBody({ age, heightCm: d.heightCm, weightKg: d.weightKg })) {
      if (problem.includes("adults") || problem.includes("age")) errors.age = problem;
      else if (problem.includes("Height")) errors.heightCm = problem;
      else errors.weightKg = problem;
    }
  }
  return errors;
}

/** The calculator input from a complete, valid draft (null while something is missing or wrong). */
export function draftToBody(d: ProfileDraft, overrides = NO_OVERRIDES): BodyInput | null {
  if (Object.keys(bodyErrors(d)).length > 0) return null;
  return {
    sex: d.sex,
    age: ageFromBirthYear(d.birthYear!),
    heightCm: d.heightCm!,
    weightKg: d.weightKg!,
    activity: d.activity,
    goal: d.goal,
    rateKgPerWeek: d.rateKgPerWeek,
    overrides,
  };
}

// ---------- height and weight inputs in any unit ----------

/**
 * Height in cm, or in feet + inches. Keeps its own boxes while you type and reports centimetres.
 * The parent gives it a new `key` when the unit changes, so the boxes start fresh from the saved cm.
 */
export function HeightInput({ cm, unit, onChange, error }: { cm: number | null; unit: HeightUnit; onChange: (cm: number | null) => void; error?: string }) {
  const start = cm !== null ? cmToFtIn(cm) : null;
  const [feet, setFeet] = useState<number | null>(start?.feet ?? null);
  const [inches, setInches] = useState<number | null>(start?.inches ?? null);
  if (unit === "cm") {
    return <NumberField label="Height" unit="cm" value={cm === null ? null : Math.round(cm * 10) / 10} onChange={onChange} placeholder="175" error={error} />;
  }
  /** Reports cm once feet are typed (inches may be empty = 0). */
  const report = (f: number | null, i: number | null) => onChange(f === null ? null : ftInToCm(f, i ?? 0));
  return (
    <div className="field">
      <div className="grid-2">
        <NumberField label="Height" unit="ft" integer value={feet} placeholder="5" onChange={(f) => { setFeet(f); report(f, inches); }} />
        <NumberField label="and" unit="in" value={inches} placeholder="9" onChange={(i) => { setInches(i); report(feet, i); }} />
      </div>
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

/** Weight in kg, pounds, or stone + pounds. Reports kilograms. Same `key` trick as HeightInput. */
export function WeightInput({ kg, unit, onChange, error, label = "Weight" }: { kg: number | null; unit: WeightUnit; onChange: (kg: number | null) => void; error?: string; label?: string }) {
  const start = kg !== null ? kgToStLb(kg) : null;
  const [stone, setStone] = useState<number | null>(start?.stone ?? null);
  const [pounds, setPounds] = useState<number | null>(start?.pounds ?? null);
  const [lb, setLb] = useState<number | null>(kg !== null ? Math.round(kgToLb(kg) * 10) / 10 : null);
  if (unit === "kg") {
    return <NumberField label={label} unit="kg" value={kg === null ? null : Math.round(kg * 10) / 10} onChange={onChange} placeholder="78" error={error} />;
  }
  if (unit === "lb") {
    return <NumberField label={label} unit="lb" value={lb} placeholder="172" error={error} onChange={(v) => { setLb(v); onChange(v === null ? null : lbToKg(v)); }} />;
  }
  const report = (s: number | null, p: number | null) => onChange(s === null ? null : stLbToKg(s, p ?? 0));
  return (
    <div className="field">
      <div className="grid-2">
        <NumberField label={label} unit="st" integer value={stone} placeholder="12" onChange={(s) => { setStone(s); report(s, pounds); }} />
        <NumberField label="and" unit="lb" value={pounds} placeholder="4" onChange={(p) => { setPounds(p); report(stone, p); }} />
      </div>
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

interface FieldsProps {
  draft: ProfileDraft;
  onChange: (d: ProfileDraft) => void;
  showErrors: boolean;
}

/** Sex, age, height, weight, and the units. */
export function BodyFields({ draft, onChange, showErrors }: FieldsProps) {
  const errors = showErrors ? bodyErrors(draft) : {};
  const set = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => onChange({ ...draft, [key]: value });
  const age = draft.birthYear === null ? null : ageFromBirthYear(draft.birthYear);
  return (
    <div className="stack">
      <Segmented
        label="Sex (the calorie formula has one version for each)"
        value={draft.sex}
        onChange={(v) => set("sex", v)}
        options={[
          { value: "male", label: "Male" },
          { value: "female", label: "Female" },
        ]}
      />
      <NumberField
        label="Age"
        unit="years"
        integer
        value={age}
        onChange={(v) => set("birthYear", v === null ? null : birthYearFromAge(Math.round(v)))}
        placeholder="27"
        error={errors.age}
      />
      <Segmented
        label="Height in"
        value={draft.heightUnit}
        onChange={(v) => set("heightUnit", v)}
        options={[
          { value: "cm", label: "cm" },
          { value: "ftin", label: "feet + inches" },
        ]}
      />
      <HeightInput key={draft.heightUnit} cm={draft.heightCm} unit={draft.heightUnit} onChange={(v) => set("heightCm", v)} error={errors.heightCm} />
      <Segmented
        label="Weight in"
        value={draft.weightUnit}
        onChange={(v) => set("weightUnit", v)}
        options={[
          { value: "kg", label: "kg" },
          { value: "lb", label: "pounds" },
          { value: "stlb", label: "stone" },
        ]}
      />
      <WeightInput key={draft.weightUnit} kg={draft.weightKg} unit={draft.weightUnit} onChange={(v) => set("weightKg", v)} error={errors.weightKg} />
    </div>
  );
}

/** Activity level, goal and speed. */
export function GoalFields({ draft, onChange }: Omit<FieldsProps, "showErrors">) {
  const set = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => onChange({ ...draft, [key]: value });
  const rates = rateOptions(draft.goal);
  return (
    <div className="stack">
      <RadioCards
        label="How active are you on a normal week?"
        value={draft.activity}
        onChange={(v) => set("activity", v)}
        options={(Object.keys(ACTIVITY) as Activity[]).map((a) => ({ value: a, label: ACTIVITY[a].label, hint: ACTIVITY[a].hint }))}
      />
      <Segmented
        label="Your goal"
        value={draft.goal}
        onChange={(goal) => {
          // pick a sensible default speed when the goal changes
          const options = rateOptions(goal);
          onChange({ ...draft, goal, rateKgPerWeek: options.includes(draft.rateKgPerWeek) ? draft.rateKgPerWeek : (options[1] ?? options[0] ?? 0) });
        }}
        options={[
          { value: "lose", label: "Lose" },
          { value: "maintain", label: "Keep" },
          { value: "gain", label: "Gain" },
        ]}
      />
      {rates.length > 0 && (
        <>
          <Chips
            label={draft.goal === "lose" ? "How fast? (slow is easier to keep up)" : "How fast?"}
            value={String(draft.rateKgPerWeek)}
            onChange={(v) => set("rateKgPerWeek", Number(v))}
            options={rates.map((r) => ({ value: String(r), label: formatRate(r, draft.weightUnit) }))}
          />
          {draft.goal === "lose" && (
            <p className="small muted">
              Safe speed is 0.5 to 1 kg (1 to 2 lb) a week (NHS). The app never goes under 1,500 kcal (men) or 1,200 kcal
              (women) a day, and never faster than 1% of your weight a week.
            </p>
          )}
        </>
      )}
    </div>
  );
}
