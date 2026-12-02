/**
 * Meters.tsx - protein, fibre, fat and carbs as four towers of plates.
 *
 * A tower has ten plates up to your target (each is 10% of it), and one more on top when it goes over:
 *  - protein and fibre are GOALS: a full tower is good (a check mark and "reached")
 *  - fat and carbs are LIMITS: more than 10% over says "over"
 * Colour is never the only signal: every tower shows its name, its numbers and its status in words.
 * A tap on a tower lifts that nutrient out on the figure.
 *
 * When protein or fibre reaches its goal while you look at the day, the plates of that tower cheer once.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { motionAllowed } from "../lib/motion";

/** One nutrient on its tower. */
export interface MeterMacro {
  key: "protein" | "fiber" | "fat" | "carbs";
  label: string;
  value: number; // grams eaten
  target: number; // grams target
  goodWhenOver: boolean; // protein and fibre: reaching the target is good; fat and carbs: a limit
}

const TO_TARGET = 10; // plates up to the target

/** Grams as the meters show them: whole numbers from 10 up, one decimal below (4.5, 62). */
function grams(n: number): string {
  const rounded = n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  return rounded.toLocaleString("en-GB");
}

/** The status line under a tower, and its style: "reached", "over", or how much is still to go / left. */
function status(m: MeterMacro): { text: string; tone: "good" | "over" | "plain" } {
  if (m.goodWhenOver) {
    if (m.value >= m.target) return { text: "reached", tone: "good" };
    return { text: `${grams(m.target - m.value)} g to go`, tone: "plain" };
  }
  if (m.value > m.target * 1.1) return { text: `${grams(m.value - m.target)} g over`, tone: "over" };
  if (m.value >= m.target) return { text: "at the limit", tone: "plain" };
  return { text: `${grams(m.target - m.value)} g left`, tone: "plain" };
}

/** False on the first frame, true right after: lets the plates slide in when the screen opens. */
function useShownAfterFirstFrame(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return shown;
}

/**
 * Which goals were reached just now, as a counter per nutrient (a new number starts a new cheer).
 * `day` is the day these numbers belong to, or null while they are still loading: opening a day whose goal
 * was already reached must not celebrate again, only a change you make on it. `onCheer` hears about it too.
 */
function useGoalCheers(macros: MeterMacro[], day: string | null, onCheer?: (both: boolean) => void): Record<string, number> {
  const [cheers, setCheers] = useState<Record<string, number>>({});
  const before = useRef<{ day: string; reached: string[] } | null>(null);
  const tell = useRef(onCheer);
  useEffect(() => {
    tell.current = onCheer;
  });
  const goals = macros.filter((m) => m.goodWhenOver);
  const reachedText = goals.filter((m) => m.value >= m.target).map((m) => m.key).join(",");
  const goalCount = goals.length;
  useEffect(() => {
    if (day === null) return;
    const now = reachedText ? reachedText.split(",") : [];
    const old = before.current;
    before.current = { day, reached: now };
    if (!old || old.day !== day) return;
    const fresh = now.filter((k) => !old.reached.includes(k));
    if (fresh.length === 0 || !motionAllowed()) return;
    setCheers((s) => ({ ...s, ...Object.fromEntries(fresh.map((k) => [k, (s[k] ?? 0) + 1])) }));
    tell.current?.(now.length === goalCount);
  }, [day, reachedText, goalCount]);
  return cheers;
}

interface Props {
  macros: MeterMacro[];
  day: string | null;
  lifted: MeterMacro["key"] | null;
  onLift: (key: MeterMacro["key"] | null) => void;
  onCheer?: (both: boolean) => void;
}

/** The four towers next to each other. */
export function NutrientMeters({ macros, day, lifted, onLift, onCheer }: Props) {
  const shown = useShownAfterFirstFrame();
  const cheers = useGoalCheers(macros, day, onCheer);
  return (
    <ul className="meters" aria-label="Protein, fibre, fat and carbs today">
      {macros.map((m) => {
        const share = m.target > 0 ? m.value / m.target : 0;
        const s = status(m);
        return (
          <li key={m.key} className={`meter ${m.key}`}>
            <button type="button" className="meter-btn" aria-pressed={lifted === m.key} onClick={() => onLift(lifted === m.key ? null : m.key)}>
              <span className="sr-only">{`${m.label}: ${grams(m.value)} of ${grams(m.target)} grams, ${s.text}.`}</span>
              {/* what you see; screen readers get the one sentence above instead */}
              <span className="meter-look" aria-hidden="true">
                <span className="meter-name">{m.label}</span>
                <span className="meter-value num">{grams(m.value)} g</span>
                <span className="meter-of num">of {grams(m.target)} g</span>
                <Tower key={cheers[m.key] ?? 0} share={shown ? share : 0} limit={!m.goodWhenOver} cheer={!!cheers[m.key]} />
                <span className={`meter-status ${s.tone}`}>
                  {s.tone === "good" && <CheckMark />}
                  {s.tone === "over" && <OverMark />}
                  {s.text}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Ten plates that fill up from the bottom, the last one partly, and one on top for "over". */
function Tower({ share, limit, cheer }: { share: number; limit: boolean; cheer: boolean }) {
  const over = share > 1.001;
  return (
    <span className={`tower${limit ? " limit" : ""}${cheer ? " cheer" : ""}`}>
      <i className={over ? "tower-plate over on" : "tower-plate over"} style={{ "--i": TO_TARGET, "--full": 1 } as CSSProperties} />
      {Array.from({ length: TO_TARGET }, (_, k) => {
        const i = TO_TARGET - 1 - k; // the first one is drawn at the bottom
        const full = Math.min(Math.max(share * TO_TARGET - i, 0), 1);
        return <i key={i} className="tower-plate" style={{ "--i": i, "--full": Number(full.toFixed(3)) } as CSSProperties} />;
      })}
    </span>
  );
}

/** A small check mark for "reached". */
function CheckMark() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.6 8.9l3.6 3.5 7.4-8.6" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A small exclamation mark for "over". */
function OverMark() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 3v6.5M8 12.6v.4" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}
