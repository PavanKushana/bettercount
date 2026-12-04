/**
 * PlanSteps.tsx - from a result to a plan:
 *  - GoalChoice: "what would you like to do?" (lose, keep, gain), with the goal the result points to marked
 *  - PlanFields: speed and activity
 *  - ThreeSteps: the plan in three small steps
 */
import { ACTIVITY, rateOptions, type Targets } from "../lib/targets";
import type { Activity, Goal } from "../lib/types";
import { formatRate, type WeightUnit } from "../lib/units";
import { Chips } from "../components/ui";
import { FigureArt } from "../figure/FigureArt";
import { useStage } from "../figure/Stage";
import { ActivityField } from "./CheckView";

const GOALS: { value: Goal; title: string; text: string; shape: string }[] = [
  { value: "lose", title: "Lose weight", text: "Slowly, so it stays off. With enough protein for your muscles.", shape: "down" },
  { value: "maintain", title: "Keep my weight", text: "Eat well and stay where you are.", shape: "same" },
  { value: "gain", title: "Gain weight", text: "Slowly, with good food. For example to build muscle.", shape: "up" },
];

/** Three big buttons. "lose" is not offered when that would end under the healthy range. */
export function GoalChoice({ value, suggested, mayLose, onPick }: { value: Goal | null; suggested: Goal; mayLose: boolean; onPick: (g: Goal) => void }) {
  return (
    <div className="stack" role="radiogroup" aria-label="What would you like to do?">
      {GOALS.map((g) => {
        const blocked = g.value === "lose" && !mayLose;
        return (
          <button
            key={g.value}
            type="button"
            role="radio"
            aria-checked={value === g.value}
            className={`goal-card plate ${g.shape}`}
            disabled={blocked}
            onClick={() => onPick(g.value)}
          >
            <GoalPicture shape={g.shape} />
            <span>
              <span className="h2">{g.title}</span>
              {suggested === g.value && <span className="badge">fits your result</span>}
              <span className="small line">
                {blocked ? "Not offered: you would end under the healthy range." : g.text}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The figure with its arms down, halfway or up, and an arrow. Its body is the same for every goal: only the arms differ. */
function GoalPicture({ shape }: { shape: string }) {
  const arms = shape === "down" ? 0.1 : shape === "up" ? 0.95 : 0.5;
  const { build } = useStage();
  return (
    <span className="goal-picture" aria-hidden="true">
      <FigureArt left={arms} right={arms} eyes={false} build={build} />
    </span>
  );
}

/** The speed for a goal, or null for "keep". Same default as before: the middle one. */
export function defaultRate(goal: Goal): number {
  const options = rateOptions(goal);
  return options[1] ?? options[0] ?? 0;
}

/** Speed (lose, gain) and activity. */
export function PlanFields({ goal, rate, activity, weightUnit, onRate, onActivity }: {
  goal: Goal;
  rate: number;
  activity: Activity | null;
  weightUnit: WeightUnit;
  onRate: (r: number) => void;
  onActivity: (a: Activity) => void;
}) {
  const rates = rateOptions(goal);
  return (
    <div className="stack">
      {rates.length > 0 && (
        <Chips
          label={goal === "lose" ? "How fast? (slow is easier to keep up)" : "How fast?"}
          value={String(rate)}
          onChange={(v) => onRate(Number(v))}
          options={rates.map((r) => ({ value: String(r), label: formatRate(r, weightUnit) }))}
        />
      )}
      <ActivityField value={activity} onChange={onActivity} />
    </div>
  );
}

/** The plan in three small steps: not twenty tips. */
export function ThreeSteps({ targets: t, activity }: { targets: Targets; activity: Activity }) {
  const steps = [
    { shape: "protein", title: `${t.protein} g protein a day`, text: `About ${Math.round(t.protein / 3)} g at each of three meals.` },
    { shape: "fiber", title: `${t.fiber} g fibre a day`, text: "Beans, lentils, whole grains, vegetables and fruit." },
    {
      shape: "carbs",
      title: activity === "sedentary" ? "Start with a daily walk" : "Keep moving",
      text: "150 to 300 minutes a week that make you breathe faster, and muscles twice a week (WHO).",
    },
  ];
  return (
    <ol className="three-steps">
      {steps.map((s) => (
        <li key={s.title}>
          <i className={`key big ${s.shape}`} aria-hidden="true">
            <i />
            <i />
            <i />
          </i>
          <span>
            <b>{s.title}</b>
            <span className="small ink-2 line">{s.text}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** "light activity" in words, for sentences. */
export function activityWords(a: Activity): string {
  return `${ACTIVITY[a].label.toLowerCase()} activity`;
}
