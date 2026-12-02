/**
 * Body.tsx - the Body tab: every check as a card with its result, and the plan.
 * Tap a card to see the whole result (what it means, what to do, how it is calculated, the sources).
 * Earlier results come from the saved weights and waists, so BMI and waist show how they moved.
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { db, logWaist, updateProfile } from "../db";
import { checkInfo, CHECKS, mayLose, runCheck, suggestedGoal, type BodyFacts, type CheckId } from "../lib/body";
import { formatDay, todayKey } from "../lib/dates";
import { fmtG, fmtInt } from "../lib/format";
import { ageFromBirthYear, bmi, computeTargets, formatBmi } from "../lib/targets";
import { NO_OVERRIDES, type Activity, type Goal, type Profile } from "../lib/types";
import { fmtRatio, waistRatio } from "../lib/waist";
import { profileToBody, unitsOf, useAppData } from "../state/AppData";
import { ScaleBar } from "../components/ScaleBar";
import { Sheet } from "../components/ui";
import { ResultSeeds } from "../seeds/ResultSeeds";
import { CheckIconFor, CheckStep, type ExtraFacts } from "./CheckView";
import { defaultRate, GoalChoice, PlanFields, ThreeSteps } from "./PlanSteps";
import { TargetsSummary } from "./TargetsSummary";

/** What the saved profile knows, as input for the checks. */
export function factsFromProfile(p: Profile, waistCm: number | null): BodyFacts {
  return {
    sex: p.sex,
    age: ageFromBirthYear(p.birthYear),
    heightCm: p.heightCm,
    weightKg: p.weightKg,
    activity: p.activityKnown === false ? null : p.activity,
    waistCm,
    fatWaistCm: p.fatWaistCm ?? null,
    neckCm: p.neckCm ?? null,
    hipCm: p.hipCm ?? null,
    measuredBurn: p.measuredBurn?.kcal ?? null,
    ...unitsOf(p),
  };
}

export function Body() {
  const { profile, targets, showToast } = useAppData();
  const [open, setOpen] = useState<CheckId | null>(null);
  const [planning, setPlanning] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const weights = useLiveQuery(() => db.weights.orderBy("date").reverse().limit(60).toArray(), []);
  const waists = useLiveQuery(() => db.waists.orderBy("date").reverse().limit(20).toArray(), []);
  if (!profile || !targets || !weights || !waists) return null;

  const facts = factsFromProfile(profile, waists[0]?.cm ?? null);
  const hasPlan = profile.planChosen !== false;

  // an earlier BMI and waist, at least two weeks old, to compare with
  const old = weights.find((w) => Date.parse(weights[0].date) - Date.parse(w.date) >= 14 * 86_400_000);
  const oldWaist = waists.find((w) => Date.parse(waists[0].date) - Date.parse(w.date) >= 14 * 86_400_000);
  const before: Partial<Record<CheckId, string>> = {
    ...(old && { bmi: `It was ${formatBmi(bmi(old.kg, profile.heightCm))} on ${formatDay(old.date)}.` }),
    ...(oldWaist && { waist: `It was ${fmtRatio(waistRatio(oldWaist.cm, profile.heightCm))} on ${formatDay(oldWaist.date)}.` }),
  };

  /** Saves the answers a check asked for. */
  async function saveExtra(extra: Partial<ExtraFacts>) {
    const { waistCm, activity, ...tape } = extra;
    if (waistCm != null) await logWaist(todayKey(), waistCm);
    const changes: Partial<Profile> = {};
    if (activity) Object.assign(changes, { activity, activityKnown: true });
    for (const key of ["fatWaistCm", "neckCm", "hipCm"] as const) if (tape[key] != null) changes[key] = tape[key]!;
    if (Object.keys(changes).length) await updateProfile(changes);
  }

  return (
    <div className="screen wide">
      <header className="screen-header">
        <h1 className="h1">My body</h1>
      </header>

      {hasPlan ? (
        <button type="button" className="plan-card" onClick={() => setShowPlan(true)}>
          <ResultSeeds />
          <span className="eyebrow">My plan: {profile.goal === "lose" ? "lose" : profile.goal === "gain" ? "gain" : "keep my weight"}</span>
          <span className="result-number">
            {fmtInt(targets.kcal)} <span className="result-unit">kcal a day</span>
          </span>
          <span className="plan-macros">
            <span><i className="key protein" />{fmtG(targets.protein)} protein</span>
            <span><i className="key fiber" />{fmtG(targets.fiber)} fibre</span>
            <span><i className="key fat" />{fmtG(targets.fat)} fat</span>
            <span><i className="key carbs" />{fmtG(targets.carbs)} carbs</span>
          </span>
        </button>
      ) : (
        <section className="plan-card">
          <span className="h2">No plan yet</span>
          <span>You only had a look. Make a plan in one minute: lose, keep or gain, and how much to eat for it.</span>
          <button type="button" className="btn btn-primary" onClick={() => setPlanning(true)}>
            Make my plan
          </button>
        </section>
      )}

      <div className="check-grid">
        {CHECKS.map((c) => {
          const r = runCheck(c.id, facts);
          return (
            <button key={c.id} type="button" className={`check-card pick-${c.id}`} onClick={() => setOpen(c.id)}>
              <span className="check-top">
                <span className="h3">{c.title}</span>
                <CheckIconFor id={c.id} size={24} />
              </span>
              {r ? (
                <>
                  <span className="check-value">{r.value} <small>{r.unit}</small></span>
                  <span className={`tone-word tone-${r.tone}`}>{r.headline}</span>
                  {r.scale && <ScaleBar small scale={r.scale} label={`${c.title}: ${r.value}, ${r.headline}`} />}
                </>
              ) : (
                <>
                  <span className="small ink-2">{c.question}</span>
                  <span className="link-btn">Calculate</span>
                </>
              )}
            </button>
          );
        })}
      </div>
      <p className="small muted">
        Check again about every 4 weeks: bodies change slowly. Estimates for healthy adults, not medical advice.
      </p>

      {open && (
        <Sheet title={checkInfo(open).title} onClose={() => setOpen(null)} tall>
          <CheckStep id={open} facts={facts} onFacts={(e) => void saveExtra(e)} before={before[open]} />
        </Sheet>
      )}
      {showPlan && (
        <Sheet
          title="My plan"
          onClose={() => setShowPlan(false)}
          tall
          footer={
            <button type="button" className="btn btn-primary btn-block" onClick={() => { setShowPlan(false); setPlanning(true); }}>
              Change my goal
            </button>
          }
        >
          <ThreeSteps targets={targets} activity={profile.activity} />
          <TargetsSummary targets={targets} body={profileToBody(profile)} weightUnit={unitsOf(profile).weightUnit} hideBody />
        </Sheet>
      )}
      {planning && <PlanSheet profile={profile} facts={facts} onClose={() => setPlanning(false)} onSaved={() => showToast("Your plan is saved.")} />}
    </div>
  );
}

/** Goal, speed and activity in one sheet, with the new calories before saving. */
function PlanSheet({ profile, facts, onClose, onSaved }: { profile: Profile; facts: BodyFacts; onClose: () => void; onSaved: () => void }) {
  const chosen = profile.planChosen !== false;
  const [goal, setGoal] = useState<Goal | null>(chosen ? profile.goal : null);
  const [rate, setRate] = useState(chosen ? profile.rateKgPerWeek : 0);
  const [activity, setActivity] = useState<Activity | null>(facts.activity);
  const ready = goal !== null && activity !== null;
  const preview = ready
    ? computeTargets({ ...profileToBody(profile), goal, activity, rateKgPerWeek: rate, overrides: profile.targets ?? NO_OVERRIDES })
    : null;
  return (
    <Sheet
      title="My goal"
      onClose={onClose}
      tall
      footer={
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={!ready}
          onClick={async () => {
            if (!goal || !activity) return;
            await updateProfile({ goal, activity, activityKnown: true, rateKgPerWeek: rate, planChosen: true });
            onClose();
            onSaved();
          }}
        >
          Save{preview ? ` (${fmtInt(preview.kcal)} kcal a day)` : ""}
        </button>
      }
    >
      <GoalChoice
        value={goal}
        suggested={suggestedGoal(facts)}
        mayLose={mayLose(facts)}
        onPick={(g) => {
          setGoal(g);
          setRate(defaultRate(g));
        }}
      />
      {goal && <PlanFields goal={goal} rate={rate} activity={activity} weightUnit={facts.weightUnit} onRate={setRate} onActivity={setActivity} />}
      {preview && preview.notes.length > 0 && preview.notes.map((n) => <p key={n.text} className={`note ${n.level === "info" ? "" : n.level}`}>{n.text}</p>)}
    </Sheet>
  );
}
