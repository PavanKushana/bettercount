/**
 * CheckView.tsx - one body check on the screen, used by the first start and by the Body tab:
 *  - CheckInputs: asks only for what the check still needs (waist, activity, neck, hip)
 *  - CheckView: what it is, the result on its scale, what it means, what to do, and how it was calculated
 */
import { useEffect, useRef, useState } from "react";
import { checkInfo, FAT, missingFor, runCheck, type BodyFacts, type CheckId, type CheckResult } from "../lib/body";
import { motionAllowed } from "../lib/motion";
import { SOURCES, type SourceId } from "../lib/sources";
import { ACTIVITY } from "../lib/targets";
import type { Activity } from "../lib/types";
import { WAIST } from "../lib/waist";
import { BmiIcon, DropIcon, MoonIcon, SunIcon, TapeIcon } from "../components/Icons";
import { ScaleBar } from "../components/ScaleBar";
import { NumberField, RadioCards } from "../components/ui";
import { ResultSeeds } from "../seeds/ResultSeeds";

const CM_PER_INCH = 2.54;

const CHECK_ICON: Record<CheckId, typeof BmiIcon> = { bmi: BmiIcon, waist: TapeIcon, rest: MoonIcon, daily: SunIcon, fat: DropIcon };

/** The small picture of a check. */
export function CheckIconFor({ id, size = 28 }: { id: CheckId; size?: number }) {
  const Icon = CHECK_ICON[id];
  return <Icon size={size} />;
}

/** The answers a check can ask for on top of sex, age, height and weight. */
export type ExtraFacts = Pick<BodyFacts, "waistCm" | "fatWaistCm" | "neckCm" | "hipCm" | "activity">;

const ACTIVITY_OPTIONS = (Object.keys(ACTIVITY) as Activity[]).map((a) => ({ value: a, label: ACTIVITY[a].label, hint: ACTIVITY[a].hint }));

/** "How active are you?", also used by the plan. */
export function ActivityField({ value, onChange }: { value: Activity | null; onChange: (a: Activity) => void }) {
  return <RadioCards label="How active are you on a normal week?" value={value ?? ("" as Activity)} onChange={onChange} options={ACTIVITY_OPTIONS} />;
}

/** A tape measurement in the person's unit; reports centimetres. */
function TapeField({ label, cm, inches, onChange, error, placeholder }: {
  label: string;
  cm: number | null;
  inches: boolean;
  onChange: (cm: number | null) => void;
  error?: string;
  placeholder: number; // in cm
}) {
  const factor = inches ? CM_PER_INCH : 1;
  return (
    <NumberField
      label={label}
      unit={inches ? "in" : "cm"}
      value={cm === null ? null : Math.round((cm / factor) * 10) / 10}
      onChange={(v) => onChange(v === null ? null : Math.round(v * factor * 10) / 10)}
      placeholder={String(Math.round(placeholder / factor))}
      error={error}
    />
  );
}

/** The extra questions of one check. "again" shows them also when they are already answered (to change them). */
export function CheckInputs({ id, facts, onDone, buttonLabel = "Calculate" }: {
  id: CheckId;
  facts: BodyFacts;
  onDone: (extra: Partial<ExtraFacts>) => void;
  buttonLabel?: string;
}) {
  const inches = facts.heightUnit === "ftin";
  const [waist, setWaist] = useState(facts.waistCm);
  const [fatWaist, setFatWaist] = useState(facts.fatWaistCm);
  const [neck, setNeck] = useState(facts.neckCm);
  const [hip, setHip] = useState(facts.hipCm);
  const [activity, setActivity] = useState(facts.activity);
  const bad = (cm: number | null, min: number, max: number) =>
    cm !== null && (cm < min || cm > max)
      ? `Between ${inches ? Math.round(min / CM_PER_INCH) : min} and ${inches ? Math.round(max / CM_PER_INCH) : max} ${inches ? "inches" : "cm"}`
      : undefined;
  const tape = (cm: number | null) => bad(cm, FAT.tape[0], FAT.tape[1]);

  let ready = false;
  if (id === "waist") ready = waist !== null && !bad(waist, WAIST.minCm, WAIST.maxCm);
  if (id === "daily") ready = activity !== null;
  if (id === "fat") ready = [fatWaist, neck, ...(facts.sex === "female" ? [hip] : [])].every((x) => x !== null && !tape(x));

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        if (id === "waist") onDone({ waistCm: waist });
        else if (id === "daily") onDone({ activity });
        else onDone({ fatWaistCm: fatWaist, neckCm: neck, hipCm: facts.sex === "female" ? hip : facts.hipCm });
      }}
    >
      {id === "waist" && (
        <>
          <TapeField label="Waist" cm={waist} inches={inches} onChange={setWaist} placeholder={84} error={bad(waist, WAIST.minCm, WAIST.maxCm)} />
          <p className="small ink-2">
            Find the bottom of your ribs and the top of your hips. Put the tape around your body halfway between them,
            breathe out normally, and measure without pulling the tape tight.
          </p>
        </>
      )}
      {id === "daily" && <ActivityField value={activity} onChange={setActivity} />}
      {id === "fat" && (
        <>
          <TapeField
            label={facts.sex === "male" ? "Waist, at the navel" : "Waist, at the narrowest place"}
            cm={fatWaist} inches={inches} onChange={setFatWaist} placeholder={facts.sex === "male" ? 86 : 72} error={tape(fatWaist)}
          />
          <TapeField label="Neck, just under the larynx" cm={neck} inches={inches} onChange={setNeck} placeholder={facts.sex === "male" ? 38 : 32} error={tape(neck)} />
          {facts.sex === "female" && <TapeField label="Hips, at the widest place" cm={hip} inches={inches} onChange={setHip} placeholder={96} error={tape(hip)} />}
          <p className="small ink-2">Keep the tape flat and level, do not pull your belly in, and measure twice.</p>
        </>
      )}
      <button type="submit" className="btn btn-primary btn-block" disabled={!ready}>
        {buttonLabel}
      </button>
    </form>
  );
}

/** Counts a number up when a result appears ("0" to "25.5"), once. Text without a number just shows. */
function CountUp({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    const end = Number(text.replace(/,/g, ""));
    if (!el || !Number.isFinite(end) || !motionAllowed()) return;
    const decimals = text.split(".")[1]?.length ?? 0;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min((now - start) / 900, 1);
      const eased = 1 - (1 - t) ** 3;
      el.textContent = t === 1 ? text : (end * eased).toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = text;
    };
  }, [text]);
  return (
    <>
      <span ref={ref} aria-hidden="true">{text}</span>
      <span className="sr-only">{text}</span>
    </>
  );
}

/** A list of source links. */
export function SourceLinks({ ids }: { ids: readonly SourceId[] }) {
  return (
    <ul className="source-list">
      {ids.map((id) => (
        <li key={id}>
          <a href={SOURCES[id].url} target="_blank" rel="noreferrer">
            {SOURCES[id].name}
          </a>
          <span className="small muted"> {SOURCES[id].what}</span>
        </li>
      ))}
    </ul>
  );
}

/** The result of a check. `before` is an earlier result to compare with ("25.9 on 1 Nov"). */
export function CheckView({ result: r, before }: { result: CheckResult; before?: string }) {
  const info = checkInfo(r.id);
  return (
    <article className="check-view stack">
      <div className={`result-hero tone-bg-${r.tone}`}>
        <ResultSeeds />
        <p className="result-number">
          <CountUp text={r.value} /> <span className="result-unit">{r.unit}</span>
        </p>
        <p className="result-headline">{r.headline}</p>
        {before && <p className="small">{before}</p>}
      </div>

      {r.scale && <ScaleBar scale={r.scale} label={`${info.title} scale. You: ${r.value} ${r.unit}, ${r.headline}.`} />}

      <section className="stack-sm">
        <h3 className="h3">What it means for you</h3>
        {r.meaning.map((m) => (
          <p key={m}>{m}</p>
        ))}
      </section>

      <section className="stack-sm">
        <h3 className="h3">What you can do</h3>
        <ol className="advice">
          {r.advice.map((a) => (
            <li key={a.text}>
              <span>{a.text}</span>{" "}
              {a.sources.map((s) => (
                <a key={s} className="source-chip" href={SOURCES[s].url} target="_blank" rel="noreferrer">
                  {SOURCES[s].short}
                </a>
              ))}
            </li>
          ))}
        </ol>
      </section>

      <details>
        <summary>What is this?</summary>
        <p className="ink-2">{info.what}</p>
      </details>
      <details>
        <summary>How it is calculated, and the sources</summary>
        <div className="stack-sm">
          {r.working.map((line) => (
            <p key={line} className="formula">{line}</p>
          ))}
          <SourceLinks ids={r.sources} />
        </div>
      </details>
      <p className="small muted">{r.limits} Not medical advice.</p>
    </article>
  );
}

/** The result if everything is known, otherwise the questions for it. */
export function CheckStep({ id, facts, onFacts, before }: { id: CheckId; facts: BodyFacts; onFacts: (extra: Partial<ExtraFacts>) => void; before?: string }) {
  const info = checkInfo(id);
  const [again, setAgain] = useState(false);
  const missing = missingFor(id, facts).length > 0;
  const result = runCheck(id, facts);
  if (missing || again || !result) {
    return (
      <div className="stack">
        <p className="ink-2">{info.what}</p>
        <CheckInputs
          id={id}
          facts={facts}
          onDone={(extra) => {
            onFacts(extra);
            setAgain(false);
          }}
        />
      </div>
    );
  }
  const canChange = (id === "waist" && result.scale !== null) || id === "daily" || id === "fat";
  return (
    <div className="stack">
      <CheckView key={result.value} result={result} before={before} />
      {canChange && (
        <button type="button" className="btn btn-sm" onClick={() => setAgain(true)}>
          {id === "daily" ? "Change my activity" : "Measure again"}
        </button>
      )}
    </div>
  );
}
