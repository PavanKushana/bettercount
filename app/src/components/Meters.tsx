/**
 * Meters.tsx - protein, fibre, fat and carbs as four pods of seeds.
 *
 * A pod has ten seeds up to your target (each is 10% of it) and two more behind the notch:
 *  - protein and fibre are GOALS: reaching the notch is good (a check mark and "reached")
 *  - fat and carbs are LIMITS: seeds behind the notch turn red, and more than 10% over says "over"
 * Colour is never the only signal: every pod shows its name, its numbers and its status in words.
 *
 * When protein or fibre reaches its goal while you look at the day, the seeds of that pod cheer once, with a short buzz.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { motionAllowed } from "../lib/motion";

/** One nutrient on its pod. */
export interface MeterMacro {
  key: "protein" | "fiber" | "fat" | "carbs";
  label: string;
  value: number; // grams eaten
  target: number; // grams target
  goodWhenOver: boolean; // protein and fibre: reaching the target is good; fat and carbs: a limit
}

const TO_TARGET = 10; // seeds up to the target
const SEEDS = 12; // the two behind the notch go up to 120%

/** Grams as the meters show them: whole numbers from 10 up, one decimal below (4.5, 62). */
function grams(n: number): string {
  const rounded = n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  return rounded.toLocaleString("en-GB");
}

/** The status line under a pod, and its style: "reached", "over", or how much is still to go / left. */
function status(m: MeterMacro): { text: string; tone: "good" | "over" | "plain" } {
  if (m.goodWhenOver) {
    if (m.value >= m.target) return { text: "reached", tone: "good" };
    return { text: `${grams(m.target - m.value)} g to go`, tone: "plain" };
  }
  if (m.value > m.target * 1.1) return { text: `${grams(m.value - m.target)} g over`, tone: "over" };
  if (m.value >= m.target) return { text: "at the limit", tone: "plain" };
  return { text: `${grams(m.target - m.value)} g left`, tone: "plain" };
}

/** False on the first frame, true right after: lets the seeds fill up when the screen opens. */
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
 * was already reached must not celebrate again, only a change you make on it.
 */
function useGoalCheers(macros: MeterMacro[], day: string | null): Record<string, number> {
  const [cheers, setCheers] = useState<Record<string, number>>({});
  const before = useRef<{ day: string; reached: string[] } | null>(null);
  const reached = macros.filter((m) => m.goodWhenOver && m.value >= m.target).map((m) => m.key);
  const reachedText = reached.join(",");
  useEffect(() => {
    if (day === null) return;
    const now = reachedText ? reachedText.split(",") : [];
    const old = before.current;
    before.current = { day, reached: now };
    if (!old || old.day !== day) return;
    const fresh = now.filter((k) => !old.reached.includes(k));
    if (fresh.length === 0 || !motionAllowed()) return;
    setCheers((s) => ({ ...s, ...Object.fromEntries(fresh.map((k) => [k, (s[k] ?? 0) + 1])) }));
    navigator.vibrate?.(30); // a short buzz, on phones that can
  }, [day, reachedText]);
  return cheers;
}

/** The four pods in a 2 x 2 grid. */
export function NutrientMeters({ macros, day }: { macros: MeterMacro[]; day: string | null }) {
  const shown = useShownAfterFirstFrame();
  const cheers = useGoalCheers(macros, day);
  return (
    <ul className="meters" aria-label="Protein, fibre, fat and carbs today">
      {macros.map((m) => {
        const share = m.target > 0 ? m.value / m.target : 0;
        const s = status(m);
        return (
          <li key={m.key} className={`meter ${m.key}`}>
            {/* what you see; screen readers get the one sentence at the bottom instead */}
            <div className="meter-head" aria-hidden="true">
              <span className="meter-name">{m.label}</span>
              <span className="meter-read num">
                <b>{grams(m.value)}</b> / {grams(m.target)} g
              </span>
            </div>
            <Pod key={cheers[m.key] ?? 0} share={shown ? share : 0} limit={!m.goodWhenOver} cheer={!!cheers[m.key]} />
            <span className={`meter-status ${s.tone}`} aria-hidden="true">
              {s.tone === "good" && <CheckMark />}
              {s.tone === "over" && <OverMark />}
              {s.text}
            </span>
            <span className="sr-only">{`${m.label}: ${grams(m.value)} of ${grams(m.target)} grams, ${s.text}.`}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Twelve seeds that fill up from the left, the last one partly. */
function Pod({ share, limit, cheer }: { share: number; limit: boolean; cheer: boolean }) {
  return (
    <div className={`pod${limit ? " limit" : ""}${cheer ? " cheer" : ""}`} aria-hidden="true">
      {Array.from({ length: SEEDS }, (_, i) => {
        const full = Math.min(Math.max(share * TO_TARGET - i, 0), 1);
        return (
          <i
            key={i}
            className={i >= TO_TARGET ? "pod-seed extra" : "pod-seed"}
            style={{ "--i": i, "--full": `${Math.round(full * 100)}%` } as CSSProperties}
          />
        );
      })}
    </div>
  );
}

/** A small check mark for "reached". */
function CheckMark() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.6 8.9c1.4 1 2.4 2 3.2 3.2C7.6 9 10 6 13.6 4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A small exclamation mark for "over". */
function OverMark() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 3v6.5M8 12.6v.4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
