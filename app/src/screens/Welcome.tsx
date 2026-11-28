/**
 * Welcome.tsx - the first start: 4 short steps.
 *  1. Welcome: what the app is, and the "not medical advice" note to accept
 *  2. About you: sex, age, height, weight (cm/kg or feet/pounds/stone)
 *  3. Goal: activity, lose / keep / gain, speed
 *  4. Your daily targets, with the working
 * Nothing is saved until the last step, so you can go back and forth freely.
 */
import { useEffect, useState } from "react";
import { requestPersistentStorage, saveProfile } from "../db";
import { todayKey } from "../lib/dates";
import { computeTargets } from "../lib/targets";
import { NO_OVERRIDES } from "../lib/types";
import { ChevronLeft } from "../components/Icons";
import { HeroDial } from "../components/HeroDial";
import { BodyFields, bodyErrors, draftToBody, emptyDraft, GoalFields, type ProfileDraft } from "./ProfileFields";
import { TargetsSummary } from "./TargetsSummary";

/** The example day on the first screen: the needle swings up to 1,240 of 1,850 kcal when it opens. */
const EXAMPLE_DAY = { kcal: 1240, kcalTarget: 1850 };

export function Welcome() {
  const [step, setStep] = useState(0);
  const [accepted, setAccepted] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft>(emptyDraft);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const body = draftToBody(draft);

  // Every step starts at the top of the page (the buttons sit at the bottom, so you are scrolled down)
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  /** Goes to the next step, or shows what is missing on this one. */
  function next() {
    if (step === 1 && Object.keys(bodyErrors(draft)).length > 0) {
      setShowErrors(true);
      return;
    }
    setShowErrors(false);
    setStep((s) => s + 1);
  }

  /** Saves the profile; the app then switches to the Today screen by itself. */
  async function finish() {
    if (!body) return;
    setSaving(true);
    await saveProfile(
      {
        sex: draft.sex,
        birthYear: draft.birthYear!,
        heightCm: draft.heightCm!,
        weightKg: draft.weightKg!,
        activity: draft.activity,
        goal: draft.goal,
        rateKgPerWeek: draft.rateKgPerWeek,
        heightUnit: draft.heightUnit,
        weightUnit: draft.weightUnit,
        targets: NO_OVERRIDES, // own targets can be set later in Me
        acceptedNoticeAt: Date.now(),
      },
      todayKey(),
    );
    void requestPersistentStorage();
  }

  return (
    <main className="welcome">
      {step > 0 && (
        <div className="row">
          <button type="button" className="icon-btn" aria-label="Back" onClick={() => setStep((s) => s - 1)}>
            <ChevronLeft />
          </button>
          <div className="steps grow" aria-label={`Step ${step} of 3`}>
            {[1, 2, 3].map((i) => (
              <span key={i} className={i <= step ? "done" : undefined} />
            ))}
          </div>
        </div>
      )}

      {step === 0 && (
        <>
          <div className="welcome-hero">
            <HeroDial kcal={EXAMPLE_DAY.kcal} kcalTarget={EXAMPLE_DAY.kcalTarget} />
          </div>
          <div className="stack-sm">
            <h1 className="wordmark">Gramometer</h1>
            <p className="h2" style={{ fontWeight: 500 }}>
              A meter for your grams.
            </p>
            <p className="ink-2">
              Your day on one dial: the needle shows the calories you have eaten, and four meters show your protein,
              fibre, fat and carbs. Home-cooked dishes are built in.
            </p>
          </div>
          <label className="check card flat">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            <span className="small">
              I understand this app gives <b>estimates for healthy adults</b> and is <b>not medical advice</b>. It is not
              made for pregnancy, breastfeeding, eating disorders or illness: then a doctor or dietitian is the right help.
            </span>
          </label>
          <div className="welcome-foot">
            <button type="button" className="btn btn-primary btn-block" disabled={!accepted} onClick={next}>
              Start
            </button>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <h1 className="h1">About you</h1>
          <p className="small muted">Stored only on this phone. No name, no email.</p>
          <BodyFields draft={draft} onChange={setDraft} showErrors={showErrors} />
          <div className="welcome-foot">
            <button type="button" className="btn btn-primary btn-block" onClick={next}>
              Next
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <h1 className="h1">Your goal</h1>
          <GoalFields draft={draft} onChange={setDraft} />
          <div className="welcome-foot">
            <button type="button" className="btn btn-primary btn-block" onClick={next}>
              See my targets
            </button>
          </div>
        </>
      )}

      {step === 3 && body && (
        <>
          <h1 className="h1">Your daily targets</h1>
          <TargetsSummary targets={computeTargets(body)} body={body} weightUnit={draft.weightUnit} />
          <div className="welcome-foot">
            <button type="button" className="btn btn-primary btn-block" disabled={saving} onClick={finish}>
              Start logging
            </button>
          </div>
        </>
      )}
    </main>
  );
}
