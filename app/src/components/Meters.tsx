/**
 * Meters.tsx - protein, fibre, fat and carbs as four slim meters under the dial.
 *
 * Each meter is a track with tick marks from 0 to 125% of your target. The small notch is the target:
 *  - protein and fibre are GOALS: reaching the notch is good (a check mark and "reached")
 *  - fat and carbs are LIMITS: the part after the notch is shaded red, and more than 10% over says "over"
 * Colour is never the only signal: every meter shows its name, its numbers and its status in words.
 *
 * The fills start at 0 and grow to their value (a CSS transition, switched off with "reduce motion").
 */
import { useEffect, useState } from "react";

/** One nutrient on its meter. */
export interface MeterMacro {
  key: "protein" | "fiber" | "fat" | "carbs";
  label: string;
  value: number; // grams eaten
  target: number; // grams target
  goodWhenOver: boolean; // protein and fibre: reaching the target is good; fat and carbs: a limit
}

/** The track covers 0 to 125% of the target, so the target notch sits at 80% of the width. */
const TRACK_MAX = 1.25;

/** Grams as the meters show them: whole numbers from 10 up, one decimal below (4.5, 62). */
function grams(n: number): string {
  const rounded = n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  return rounded.toLocaleString("en-GB");
}

/** The status line under a meter, and its style: "reached", "over", or how much is still to go / left. */
function status(m: MeterMacro): { text: string; tone: "good" | "over" | "plain" } {
  if (m.goodWhenOver) {
    if (m.value >= m.target) return { text: "reached", tone: "good" };
    return { text: `${grams(m.target - m.value)} g to go`, tone: "plain" };
  }
  if (m.value > m.target * 1.1) return { text: `${grams(m.value - m.target)} g over`, tone: "over" };
  if (m.value >= m.target) return { text: "at the limit", tone: "plain" };
  return { text: `${grams(m.target - m.value)} g left`, tone: "plain" };
}

/** False on the first frame, true right after: lets the fills grow from 0 when the screen opens. */
function useShownAfterFirstFrame(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return shown;
}

/** The four meters in a 2 x 2 grid. */
export function NutrientMeters({ macros }: { macros: MeterMacro[] }) {
  const shown = useShownAfterFirstFrame();
  return (
    <ul className="meters" aria-label="Protein, fibre, fat and carbs today">
      {macros.map((m) => {
        const share = m.target > 0 ? m.value / m.target : 0;
        const fill = shown ? (Math.min(share, TRACK_MAX) / TRACK_MAX) * 100 : 0;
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
            <div className={m.goodWhenOver ? "meter-track" : "meter-track limit"} aria-hidden="true">
              <span className="meter-fill" style={{ width: `${fill}%` }} />
            </div>
            <span className={`meter-status ${s.tone}`} aria-hidden="true">
              {s.tone === "good" && <CheckMark />}
              {s.tone === "over" && <OverMark />}
              {s.text}
            </span>
            <span className="sr-only">
              {`${m.label}: ${grams(m.value)} of ${grams(m.target)} grams, ${s.text}.`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** A small check mark for "reached". */
function CheckMark() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
      <path d="m3 8.5 3.2 3.2L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A small exclamation mark for "over". */
function OverMark() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 3v6.5M8 12.6v.4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
