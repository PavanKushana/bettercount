/**
 * TargetsSummary.tsx - "your targets": the results after your details, in 3 parts.
 *  1. Your body: BMI on a WHO scale bar with a "You" marker, your healthy weight, how far you are from it
 *  2. Your calories: resting burn -> maintenance -> your target, and how long to the healthy range
 *  3. Your daily targets: protein, fibre, fat, carbs (marked when you set them yourself)
 * Plus safety notes and, folded away, the full working of every number with its source.
 */
import type { ReactNode } from "react";
import { fmtG, fmtInt } from "../lib/format";
import { ACTIVITY, RULES, bmiCategory, formatBmi, type BmiCategory, type BodyInput, type Targets } from "../lib/targets";
import { formatWeight, formatWeightChange, type WeightUnit } from "../lib/units";
import { NoteList } from "../components/ui";

// WHO groups: full name, a short name + BMI range for under the bar, and the bar colour
const CATEGORY: Record<BmiCategory, { label: string; short: string; range: string; colour: string }> = {
  underweight: { label: "Underweight", short: "Under", range: "< 18.5", colour: "var(--tone-low)" },
  healthy: { label: "Healthy", short: "Healthy", range: "18.5 to < 25", colour: "var(--tone-good)" },
  overweight: { label: "Overweight", short: "Over", range: "25 to < 30", colour: "var(--tone-mid)" },
  obese1: { label: "Obesity, class 1", short: "Obesity", range: "30 +", colour: "var(--tone-high)" },
  obese2: { label: "Obesity, class 2", short: "Obesity", range: "30 +", colour: "var(--tone-high)" },
  obese3: { label: "Obesity, class 3", short: "Obesity", range: "30 +", colour: "var(--tone-high)" },
};

// The scale bar shows BMI 15 to 40; each WHO group gets a width that matches its BMI span.
const SCALE_MIN = 15;
const SCALE_MAX = 40;
const SEGMENTS: { cat: BmiCategory; from: number; to: number }[] = [
  { cat: "underweight", from: SCALE_MIN, to: RULES.bmi.healthyMin },
  { cat: "healthy", from: RULES.bmi.healthyMin, to: RULES.bmi.overweightFrom },
  { cat: "overweight", from: RULES.bmi.overweightFrom, to: RULES.bmi.obeseFrom },
  { cat: "obese1", from: RULES.bmi.obeseFrom, to: SCALE_MAX },
];

/** Position on the scale bar in percent (values outside 15 to 40 stick to the ends). */
function scalePct(value: number): number {
  const v = Math.min(Math.max(value, SCALE_MIN), SCALE_MAX);
  return ((v - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100;
}

/** The WHO BMI scale as a bar, with a "You" marker. Every group is named under the bar (not colour alone). */
function BmiScale({ value }: { value: number }) {
  const pct = scalePct(value);
  return (
    <div className="bmi-scale" role="img" aria-label={`WHO BMI scale. Your BMI is ${formatBmi(value)}, ${CATEGORY[bmiCategory(value)].label.toLowerCase()}.`}>
      <div className="bmi-marker" style={{ left: `${pct}%` }}>
        <span>You {formatBmi(value)}</span>
      </div>
      <div className="bmi-bar">
        {SEGMENTS.map((s) => (
          <span key={s.cat} style={{ flexGrow: s.to - s.from, background: CATEGORY[s.cat].colour }} />
        ))}
      </div>
      <div className="bmi-labels">
        {SEGMENTS.map((s) => (
          <span key={s.cat} style={{ flexGrow: s.to - s.from }}>
            {CATEGORY[s.cat].short}
            <small>{CATEGORY[s.cat].range}</small>
          </span>
        ))}
      </div>
    </div>
  );
}

/** One line in the calories ladder: name, number, and what it means. */
function CalorieRow({ label, kcal, hint, strong }: { label: string; kcal: number; hint: ReactNode; strong?: boolean }) {
  return (
    <div className={`kcal-row${strong ? " strong" : ""}`}>
      <div className="spread">
        <span className="kcal-label">{label}</span>
        <span className="kcal-value">{fmtInt(kcal)} kcal</span>
      </div>
      <p className="small muted">{hint}</p>
    </div>
  );
}

/** One target tile; "your own" when you set it, with the app's suggestion next to it. */
function TargetTile({ keyClass, label, value, suggested, own }: { keyClass: string; label: string; value: number; suggested: number; own: boolean }) {
  return (
    <div className="target-tile">
      <div className="label">
        <i className={`key ${keyClass}`} />
        {label}
      </div>
      <div className="value">{fmtG(value)}</div>
      {own && <div className="small muted">your own · suggested {fmtG(suggested)}</div>}
    </div>
  );
}

interface Props {
  targets: Targets;
  body: BodyInput;
  weightUnit: WeightUnit;
  action?: ReactNode; // e.g. the "Change my targets" button in Me
  hideBody?: boolean; // the body part is on the Body tab already
}

export function TargetsSummary({ targets: t, body, weightUnit, action, hideBody }: Props) {
  const w = (kg: number) => formatWeight(kg, weightUnit);
  const gapText =
    t.healthyGapKg > 0
      ? `You are ${formatWeightChange(t.healthyGapKg, weightUnit)} above it.`
      : t.healthyGapKg < 0
        ? `You are ${formatWeightChange(-t.healthyGapKg, weightUnit)} below it.`
        : "You are inside it.";
  const change = t.dailyChangeKcal;
  const own = (k: "kcal" | "protein" | "fat" | "fiber") => t.custom.includes(k);

  let targetHint: ReactNode;
  const perWeek = formatWeightChange(t.rateKgPerWeek, weightUnit);
  if (change < -5) targetHint = <>{fmtInt(-change)} under maintenance: you lose about {perWeek} a week.</>;
  else if (change > 5) targetHint = <>{fmtInt(change)} over maintenance: you gain about {perWeek} a week.</>;
  else targetHint = "The same as maintenance: your weight stays about the same.";

  return (
    <div className="stack">
      {/* 1. body */}
      {!hideBody && <section className="stack-sm">
        <p className="eyebrow">Your body</p>
        <p>
          <span className="big-number" style={{ fontSize: 36 }}>
            {formatBmi(t.bmi)}
          </span>{" "}
          <span className="h3">BMI, {CATEGORY[t.bmiCategory].label.toLowerCase()}</span>
        </p>
        <BmiScale value={t.bmi} />
        <p>
          Healthy weight for your height: <b>{w(t.healthyMinKg)} to {w(t.healthyMaxKg)}</b>. {gapText}
        </p>
        <p className="small muted">
          BMI can not tell muscle from fat, so it is a rough guide (WHO scale, used worldwide).
        </p>
      </section>}

      {/* 2. calories */}
      <section className="stack-sm">
        <p className="eyebrow">Your calories</p>
        <div className="kcal-ladder">
          <CalorieRow label="Resting burn" kcal={t.bmr} hint="What your body uses lying still all day." />
          <CalorieRow label="Maintenance" kcal={t.tdee} hint={`Keeps your weight the same, with ${ACTIVITY[body.activity].label.toLowerCase()} activity.`} />
          <CalorieRow label={own("kcal") ? "Your target (your own)" : "Your target"} kcal={t.kcal} hint={targetHint} strong />
        </div>
        {t.goalWeightKg !== null && t.weeksToGoal !== null && (
          <p className="small ink-2">
            At this pace you reach {w(t.goalWeightKg)}, the edge of your healthy range, in about <b>{t.weeksToGoal} week{t.weeksToGoal === 1 ? "" : "s"}</b>.
          </p>
        )}
      </section>

      {/* 3. daily targets */}
      <section className="stack-sm">
        <div className="spread">
          <p className="eyebrow">Your daily targets</p>
          {action}
        </div>
        <div className="target-grid">
          <TargetTile keyClass="protein" label="Protein" value={t.protein} suggested={t.suggested.protein} own={own("protein")} />
          <TargetTile keyClass="fiber" label="Fibre, at least" value={t.fiber} suggested={t.suggested.fiber} own={own("fiber")} />
          <TargetTile keyClass="fat" label="Fat" value={t.fat} suggested={t.suggested.fat} own={own("fat")} />
          <div className="target-tile">
            <div className="label">
              <i className="key carbs" />
              Carbs
            </div>
            <div className="value">{fmtG(t.carbs)}</div>
            <div className="small muted">the calories left over</div>
          </div>
        </div>
        <p className="small ink-2">
          Keep saturated fat under {fmtG(t.satFatMax)} and salt under {fmtG(t.saltMax)} a day.
        </p>
      </section>

      <NoteList notes={t.notes} />

      <details>
        <summary>How these numbers are made</summary>
        <div className="stack-sm" style={{ marginTop: 8 }}>
          <p className="formula">
            <b>BMI</b> = {body.weightKg.toFixed(1)} kg / ({(body.heightCm / 100).toFixed(2)} m x {(body.heightCm / 100).toFixed(2)} m) ={" "}
            {formatBmi(t.bmi)}. Healthy 18.5 to less than 25, overweight 25 to less than 30, obesity from 30 (WHO, CDC).
          </p>
          <p className="formula">
            <b>Resting burn</b> (Mifflin-St Jeor, 1990) = 10 x {body.weightKg.toFixed(1)} + 6.25 x {body.heightCm.toFixed(1)} - 5 x {body.age}{" "}
            {body.sex === "male" ? "+ 5" : "- 161"} = {fmtInt(t.bmr)} kcal
          </p>
          <p className="formula">
            <b>Maintenance</b> = {fmtInt(t.bmr)} x {ACTIVITY[body.activity].factor} ({ACTIVITY[body.activity].label.toLowerCase()}) ={" "}
            {fmtInt(t.tdee)} kcal
          </p>
          <p className="formula">
            <b>Target</b> = {fmtInt(t.tdee)} {change < 0 ? "-" : "+"} {fmtInt(Math.abs(change))} = {fmtInt(t.kcal)} kcal
            {own("kcal") ? " (your own number)" : " (rounded to 10)"}. 1 kg of body weight is counted as about{" "}
            {fmtInt(RULES.kcalPerKgBodyWeight)} kcal.
          </p>
          <p className="formula">
            <b>Protein</b> = {t.proteinPerKg.toFixed(1)} g per kg x {t.proteinRefWeightKg.toFixed(1)} kg = {fmtG(t.protein)}
            {t.proteinRefWeightKg < body.weightKg && " (weight capped at the top of your healthy range)"}
          </p>
          <p className="formula">
            <b>Fat</b> = {Math.round(((t.fat * 9) / t.kcal) * 100)}% of calories / 9 kcal per g = {fmtG(t.fat)}. <b>Fibre</b> = at least 30 g, or 14 g per
            1,000 kcal = {fmtG(t.fiber)}. <b>Carbs</b> = the calories left / 4 = {fmtG(t.carbs)}.
          </p>
          <p className="small muted">
            Sources: Mifflin et al. 1990 (calorie formula), WHO (BMI groups), NHS and NICE (safe speed), Harvard Health
            (calorie minimums), ICMR-NIN 2020 and ISSN 2017 (protein), WHO and DGE (fat, fibre, salt). Estimates for
            healthy adults, not medical advice. Weigh yourself for 2 to 3 weeks and
            adjust if your weight moves faster or slower than planned.
          </p>
        </div>
      </details>
    </div>
  );
}
