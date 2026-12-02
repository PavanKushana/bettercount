/**
 * Start.tsx - the first start, one question per screen:
 *   hello (moving seeds + note) -> sex -> age -> height -> weight -> pick what to calculate
 *   -> each result (with "just look" at any time) -> what would you like to do? -> your plan
 * Nothing is saved until the end ("Start with my food" or "Just look"), so you can go back and forth freely.
 */
import gsap from "gsap";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { logWaist, requestPersistentStorage, saveProfile } from "../db";
import { APP } from "../lib/app";
import { CHECKS, checkInfo, mayLose, missingFor, nextCheck, suggestedGoal, type BodyFacts, type CheckId } from "../lib/body";
import { todayKey } from "../lib/dates";
import { motionAllowed } from "../lib/motion";
import { ageFromBirthYear, birthYearFromAge, computeTargets, validateBody } from "../lib/targets";
import { NO_OVERRIDES, type Activity, type Goal } from "../lib/types";
import { ChevronLeft } from "../components/Icons";
import { NumberField, Segmented } from "../components/ui";
import { ResultSeeds } from "../seeds/ResultSeeds";
import { SeedPrint } from "../seeds/SeedPrint";
import { SeedStory, type StoryPart } from "../seeds/SeedStory";
import { CheckIconFor, CheckStep, type ExtraFacts } from "./CheckView";
import { defaultRate, GoalChoice, PlanFields, ThreeSteps } from "./PlanSteps";
import { emptyDraft, HeightInput, WeightInput, type ProfileDraft } from "./ProfileFields";
import { AgeRuler, AgeSeeds, HeightStage, WeightRuler } from "./StartPictures";
import { TargetsSummary } from "./TargetsSummary";

type Step = "hello" | "sex" | "age" | "height" | "weight" | "pick" | "result" | "goal" | "fields" | "plan";
const QUIZ: Step[] = ["sex", "age", "height", "weight"];

/** The two halves of the promise, each belonging to one shape of the welcome animation. */
const PROMISE = APP.tagline.split(/(?<=\.)\s+/);
const PROMISE_PART: StoryPart[] = ["person", "bowl"];

/** Pictures for the two answers of the first question. Same shape, other colour: nothing more is meant. */
const SEX_SEEDS = {
  female: { kcal: 100, protein: 0, carbs: 0, fat: 10, fiber: 10 },
  male: { kcal: 100, protein: 0, carbs: 10, fat: 10, fiber: 0 },
} as const;

const NO_EXTRA: ExtraFacts = { waistCm: null, fatWaistCm: null, neckCm: null, hipCm: null, activity: null };

export function Start() {
  const [step, setStep] = useState<Step>("hello");
  const [accepted, setAccepted] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft>(emptyDraft);
  const [sexPicked, setSexPicked] = useState(false);
  const [ageMode, setAgeMode] = useState<"age" | "year">("age");
  const [extra, setExtra] = useState<ExtraFacts>(NO_EXTRA);
  const [picked, setPicked] = useState<CheckId[]>(["bmi"]);
  const [current, setCurrent] = useState<CheckId>("bmi");
  const [seen, setSeen] = useState<CheckId[]>([]);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [showError, setShowError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [story, setStory] = useState<StoryPart>("flower");
  const [dragged, setDragged] = useState(0); // counts drags: a new number puts the dragged value into the feet and pound boxes
  const screen = useRef<HTMLDivElement>(null);

  // Every step starts at the top and grows in
  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (!motionAllowed() || !screen.current || step === "hello") return;
    const tween = gsap.from(screen.current.children, { y: 34, scale: 0.95, opacity: 0, duration: 0.55, ease: "power3.out", stagger: 0.07, clearProps: "all" });
    return () => {
      tween.progress(1).kill();
    };
  }, [step, current]);

  const errors = questionErrors(draft);
  const set = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const facts: BodyFacts = {
    sex: draft.sex,
    age: draft.birthYear === null ? 0 : ageFromBirthYear(draft.birthYear),
    heightCm: draft.heightCm ?? 0,
    weightKg: draft.weightKg ?? 0,
    heightUnit: draft.heightUnit,
    weightUnit: draft.weightUnit,
    measuredBurn: null,
    ...extra,
  };

  /** Goes to a step and hides old error messages. */
  function go(to: Step) {
    setShowError(false);
    setStep(to);
  }

  /** The "Next" of a question: checks that question only. */
  function nextQuestion() {
    if (step !== "sex" && errors[step as "age" | "height" | "weight"]) return setShowError(true);
    const i = QUIZ.indexOf(step);
    // before anything is calculated: an earlier answer that is not possible (or under 18) is shown again
    if (i === QUIZ.length - 1) {
      const wrong = (["age", "height", "weight"] as const).find((q) => errors[q]);
      if (wrong) {
        setStep(wrong);
        return setShowError(true);
      }
    }
    go(i < QUIZ.length - 1 ? QUIZ[i + 1] : "pick");
  }

  /** Opens a result. */
  function open(id: CheckId) {
    setCurrent(id);
    setSeen((s) => (s.includes(id) ? s : [...s, id]));
    go("result");
  }

  /** What comes after the result on screen: the next picked one, or the one the guide suggests. */
  const nextPicked = picked.find((id) => !seen.includes(id)) ?? null;
  const nextGuided = nextPicked ?? nextCheck(seen, facts);

  function back() {
    const i = QUIZ.indexOf(step);
    if (i === 0) return go("hello");
    if (i > 0) return go(QUIZ[i - 1]);
    if (step === "pick") return go("weight");
    if (step === "result") {
      const at = seen.indexOf(current);
      if (at <= 0) {
        setSeen([]);
        return go("pick");
      }
      setSeen(seen.slice(0, at));
      setCurrent(seen[at - 1]);
      return;
    }
    if (step === "goal") return seen.length ? open(seen[seen.length - 1]) : go("pick");
    if (step === "fields") return go("goal");
    go("fields");
  }

  /** Saves everything. Without a plan ("just look") the app opens on the Body tab and offers the plan there. */
  async function finish(withPlan: boolean) {
    if (saving || draft.birthYear === null || draft.heightCm === null || draft.weightKg === null) return;
    setSaving(true);
    const today = todayKey();
    if (extra.waistCm !== null) await logWaist(today, extra.waistCm);
    await saveProfile(
      {
        sex: draft.sex,
        birthYear: draft.birthYear,
        heightCm: draft.heightCm,
        weightKg: draft.weightKg,
        heightUnit: draft.heightUnit,
        weightUnit: draft.weightUnit,
        activity: extra.activity ?? "light",
        activityKnown: extra.activity !== null,
        goal: withPlan ? (goal ?? "maintain") : "maintain",
        rateKgPerWeek: withPlan ? draft.rateKgPerWeek : 0,
        targets: NO_OVERRIDES, // own targets can be set later in Me
        planChosen: withPlan,
        ...(extra.neckCm !== null && { neckCm: extra.neckCm }),
        ...(extra.hipCm !== null && { hipCm: extra.hipCm }),
        ...(extra.fatWaistCm !== null && { fatWaistCm: extra.fatWaistCm }),
        acceptedNoticeAt: Date.now(),
      },
      today,
    );
    void requestPersistentStorage();
  }

  // ---------- hello ----------
  if (step === "hello") {
    return (
      <main className="hello">
        <SeedStory onPart={setStory} />
        <div className="hello-panel">
          <div>
            <h1 className="wordmark">{APP.name}</h1>
            <p className="hello-tagline">
              {PROMISE.map((words, i) => (
                <span key={words} className={story === "flower" || story === PROMISE_PART[i] ? "on" : undefined}>
                  {words}
                </span>
              ))}
            </p>
          </div>
          <label className="check">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            <span className="small">
              I am 18 or older and I understand: these are <b>estimates for healthy adults</b>, <b>not medical advice</b>. Not for
              pregnancy, breastfeeding, eating disorders or illness: then please ask a doctor or dietitian.
            </span>
          </label>
          <button type="button" className="btn btn-primary btn-block" disabled={!accepted} onClick={() => go("sex")}>
            Start
          </button>
          <p className="small muted hello-note">
            Stays on this phone. No account, no name, no email.
          </p>
        </div>
      </main>
    );
  }

  // ---------- the four questions ----------
  if (QUIZ.includes(step)) {
    const at = QUIZ.indexOf(step);
    return (
      <form
        className={`quiz quiz-${step}`}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          nextQuestion();
        }}
      >
        <QuizTop at={at} onBack={back} />
        <div className="quiz-body" ref={screen}>
          {step === "sex" && (
            <Question title="Let's start with you" why="The calorie formula has one version for men and one for women. Hormone treatment or intersex: please ask a doctor which one fits.">
              <div className="sex-cards" role="radiogroup" aria-label="Sex">
                {(["female", "male"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={sexPicked && draft.sex === s}
                    className="sex-card"
                    onClick={() => {
                      set("sex", s);
                      setSexPicked(true);
                      go("age");
                    }}
                  >
                    <SeedPrint n={SEX_SEEDS[s]} size={92} />
                    {s === "female" ? "Female" : "Male"}
                  </button>
                ))}
              </div>
            </Question>
          )}
          {step === "age" && (
            <Question title="How old are you?" why="Your body uses a little less energy every year. Only the year is saved, so the age can be one year off: that changes the result by 5 kcal.">
              <AgeSeeds age={draft.birthYear === null ? null : facts.age} />
              <Segmented
                label="Type" hideLabel value={ageMode} onChange={setAgeMode}
                options={[{ value: "age", label: "Age" }, { value: "year", label: "Birth year" }]}
              />
              <NumberField
                key={ageMode}
                label={ageMode === "age" ? "Age" : "Birth year"}
                unit={ageMode === "age" ? "years" : undefined}
                integer
                autoFocus
                value={draft.birthYear === null ? null : ageMode === "age" ? ageFromBirthYear(draft.birthYear) : draft.birthYear}
                onChange={(v) => set("birthYear", v === null ? null : ageMode === "age" ? birthYearFromAge(Math.round(v)) : Math.round(v))}
                placeholder={ageMode === "age" ? "27" : "1999"}
                error={showError ? errors.age : undefined}
              />
              {ageMode === "age" && (
                <AgeRuler age={draft.birthYear === null ? null : facts.age} onChange={(a) => set("birthYear", birthYearFromAge(a))} />
              )}
            </Question>
          )}
          {step === "height" && (
            <Question title="How tall are you?" why="Together with your weight it gives your BMI and your healthy weight range.">
              <HeightStage
                cm={draft.heightCm}
                unit={draft.heightUnit}
                onChange={(cm) => {
                  set("heightCm", cm);
                  setDragged((n) => n + 1);
                }}
              />
              <Segmented
                label="Height in" hideLabel value={draft.heightUnit} onChange={(v) => set("heightUnit", v)}
                options={[{ value: "cm", label: "cm" }, { value: "ftin", label: "feet + inches" }]}
              />
              <HeightInput key={draft.heightUnit === "cm" ? "cm" : `ftin-${dragged}`} cm={draft.heightCm} unit={draft.heightUnit} onChange={(v) => set("heightCm", v)} error={showError ? errors.height : undefined} />
            </Question>
          )}
          {step === "weight" && (
            <Question title="What do you weigh?" why="Best in the morning, before breakfast. A guess is fine for now, you can change it any time.">
              <Segmented
                label="Weight in" hideLabel value={draft.weightUnit} onChange={(v) => set("weightUnit", v)}
                options={[{ value: "kg", label: "kg" }, { value: "lb", label: "pounds" }, { value: "stlb", label: "stone" }]}
              />
              <WeightInput key={draft.weightUnit === "kg" ? "kg" : `${draft.weightUnit}-${dragged}`} kg={draft.weightKg} unit={draft.weightUnit} onChange={(v) => set("weightKg", v)} error={showError ? errors.weight : undefined} />
              <WeightRuler
                kg={draft.weightKg}
                unit={draft.weightUnit}
                onChange={(kg) => {
                  set("weightKg", Math.round(kg * 100) / 100);
                  setDragged((n) => n + 1);
                }}
              />
            </Question>
          )}
        </div>
        {step !== "sex" && (
          <div className="quiz-foot">
            <button type="submit" className="btn btn-primary btn-block">Next</button>
          </div>
        )}
      </form>
    );
  }

  // ---------- pick what to calculate ----------
  if (step === "pick") {
    const all = picked.length === CHECKS.length;
    return (
      <Page onBack={back} refBox={screen}>
        <h1 className="h1">What would you like to know?</h1>
        <p className="ink-2">Pick one or more. Each one explains itself, shows your result on a scale and says what you can do.</p>
        <div className="pick-list">
          {CHECKS.map((c) => {
            const on = picked.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                className={`pick-card pick-${c.id}`}
                role="checkbox"
                aria-checked={on}
                aria-label={c.title}
                onClick={() => setPicked(CHECKS.map((x) => x.id).filter((id) => (id === c.id ? !on : picked.includes(id))))}
              >
                <span className="pick-icon"><CheckIconFor id={c.id} /></span>
                <span className="grow">
                  <span className="h3">{c.title}</span>
                  <span className="small line">{c.question}</span>
                  <span className="small muted line">Needs: {c.needs}</span>
                </span>
                <i className="pick-mark" aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <button type="button" className="link-btn" onClick={() => setPicked(all ? ["bmi"] : CHECKS.map((c) => c.id))}>
          {all ? "Only BMI" : "Pick all"}
        </button>
        <div className="quiz-foot">
          <button type="button" className="btn btn-primary btn-block" disabled={picked.length === 0} onClick={() => { setSeen([]); open(picked[0]); }}>
            Calculate{picked.length > 1 ? ` (${picked.length})` : ""}
          </button>
        </div>
      </Page>
    );
  }

  // ---------- one result ----------
  if (step === "result") {
    const waiting = missingFor(current, facts).length > 0;
    return (
      <Page onBack={back} refBox={screen}>
        <h1 className="h1">{checkInfo(current).title}</h1>
        <CheckStep key={current} id={current} facts={facts} onFacts={(e) => setExtra((x) => ({ ...x, ...e }))} />
        <div className="quiz-foot column">
          {!waiting && nextPicked && (
            <button type="button" className="btn btn-primary btn-block" onClick={() => open(nextPicked)}>
              Next: {checkInfo(nextPicked).title}
            </button>
          )}
          {!waiting && !nextPicked && (
            <>
              <button type="button" className="btn btn-primary btn-block" onClick={() => go("goal")}>
                Make my plan
              </button>
              {nextGuided && (
                <button type="button" className="btn btn-block" onClick={() => open(nextGuided)}>
                  First: {checkInfo(nextGuided).title}
                </button>
              )}
            </>
          )}
          {waiting && (
            <button type="button" className="btn btn-block" onClick={() => (nextPicked ? open(nextPicked) : go("goal"))}>
              Skip this one
            </button>
          )}
          <button type="button" className="link-btn center" disabled={saving} onClick={() => void finish(false)}>
            Just look, no plan
          </button>
        </div>
      </Page>
    );
  }

  // ---------- goal, speed and activity, plan ----------
  if (step === "goal") {
    return (
      <Page onBack={back} refBox={screen}>
        <h1 className="h1">What would you like to do?</h1>
        <GoalChoice
          value={goal}
          suggested={suggestedGoal(facts)}
          mayLose={mayLose(facts)}
          onPick={(g) => {
            setGoal(g);
            set("rateKgPerWeek", defaultRate(g));
            go("fields");
          }}
        />
        <div className="quiz-foot column">
          <button type="button" className="link-btn center" disabled={saving} onClick={() => void finish(false)}>
            Just look, no plan
          </button>
        </div>
      </Page>
    );
  }

  const planGoal = goal ?? "maintain";
  if (step === "fields") {
    return (
      <Page onBack={back} refBox={screen}>
        <h1 className="h1">Almost there</h1>
        <PlanFields
          goal={planGoal}
          rate={draft.rateKgPerWeek}
          activity={extra.activity}
          weightUnit={draft.weightUnit}
          onRate={(r) => set("rateKgPerWeek", r)}
          onActivity={(a: Activity) => setExtra((x) => ({ ...x, activity: a }))}
        />
        <div className="quiz-foot">
          <button type="button" className="btn btn-primary btn-block" disabled={extra.activity === null} onClick={() => go("plan")}>
            Show my plan
          </button>
        </div>
      </Page>
    );
  }

  const body = { ...facts, activity: extra.activity ?? ("light" as const), goal: planGoal, rateKgPerWeek: draft.rateKgPerWeek, overrides: NO_OVERRIDES };
  const targets = computeTargets(body);
  return (
    <Page onBack={back} refBox={screen}>
      <h1 className="h1">Your plan</h1>
      <div className="plan-hero">
        <ResultSeeds />
        <p className="eyebrow">Every day</p>
        <p className="result-number">{targets.kcal.toLocaleString("en-GB")} <span className="result-unit">kcal</span></p>
        <p>In three small steps:</p>
      </div>
      <ThreeSteps targets={targets} activity={body.activity} />
      <TargetsSummary targets={targets} body={body} weightUnit={draft.weightUnit} hideBody />
      <div className="quiz-foot">
        <button type="button" className="btn btn-primary btn-block" disabled={saving} onClick={() => void finish(true)}>
          Start with my food
        </button>
      </div>
    </Page>
  );
}

// ---------- parts ----------

/** What is wrong with each answer, checked one by one (so 16 is refused right at the age question). */
function questionErrors(d: ProfileDraft): { age?: string; height?: string; weight?: string } {
  const fine = { age: 30, heightCm: 170, weightKg: 70 };
  const check = (part: Partial<typeof fine>) => validateBody({ ...fine, ...part })[0];
  return {
    age: d.birthYear === null ? "Type your age" : check({ age: ageFromBirthYear(d.birthYear) }),
    height: d.heightCm === null ? "Type your height" : check({ heightCm: d.heightCm }),
    weight: d.weightKg === null ? "Type your weight" : check({ weightKg: d.weightKg }),
  };
}

/** The back arrow, and the stem that grows a leaf for every answer. */
function QuizTop({ at, onBack }: { at: number; onBack: () => void }) {
  return (
    <div className="quiz-top">
      <button type="button" className="icon-btn" aria-label="Back" onClick={onBack}>
        <ChevronLeft />
      </button>
      <div
        className="quiz-progress"
        role="img"
        aria-label={`Question ${at + 1} of ${QUIZ.length}`}
        style={{ "--stem": `${((at + 1) / QUIZ.length) * 100}%` } as CSSProperties}
      >
        {QUIZ.map((q, i) => (
          <i key={q} className={i <= at ? "done" : undefined} />
        ))}
      </div>
    </div>
  );
}

/** One question with the reason we ask. */
function Question({ title, why, children }: { title: string; why: string; children: ReactNode }) {
  return (
    <>
      <h1 className="quiz-title">{title}</h1>
      {children}
      <p className="small quiz-why">
        <b>Why we ask:</b> {why}
      </p>
    </>
  );
}

/** A plain page with a back arrow (after the questions). */
function Page({ onBack, refBox, children }: { onBack: () => void; refBox: React.RefObject<HTMLDivElement | null>; children: ReactNode }) {
  return (
    <main className="welcome">
      <div>
        <button type="button" className="icon-btn" aria-label="Back" onClick={onBack}>
          <ChevronLeft />
        </button>
      </div>
      <div className="welcome-body" ref={refBox}>
        {children}
      </div>
    </main>
  );
}
