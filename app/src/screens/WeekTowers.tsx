/**
 * WeekTowers.tsx - the calories of seven days as towers of plates. One plate is 10% of the target, the dashed line is 100%.
 * The colours show where the calories came from. A tap chooses a day, a second tap opens it; the same numbers are in the
 * table below.
 */
import type { CSSProperties } from "react";
import { formatDay, weekdayLetter } from "../lib/dates";
import { fmtInt } from "../lib/format";
import type { NutrientTotals } from "../lib/types";
import { KINDS } from "../figure/mix";

export interface DayTotal {
  day: string;
  logged: boolean;
  n: NutrientTotals;
}

const MOST = 14; // higher towers are cut off, the number under them is not
const TO_TARGET = 10;

interface Props {
  totals: DayTotal[];
  kinds: number[][]; // the slices of every day
  targetKcal: number;
  picked: number;
  today: string;
  onPick: (index: number) => void;
  onOpen: (day: string) => void;
}

export function WeekTowers({ totals, kinds, targetKcal, picked, today, onPick, onOpen }: Props) {
  return (
    <div className="towers" role="group" aria-label={`Calories per day this week. Your target is ${fmtInt(targetKcal)} kcal.`}>
      <div className="towers-line" aria-hidden="true">
        <span>target</span>
      </div>
      {totals.map((t, i) => {
        const count = Math.min(MOST, Math.round((t.n.kcal / Math.max(targetKcal, 1)) * TO_TARGET));
        const future = t.day > today;
        return (
          <button
            key={t.day}
            type="button"
            className="tower-day"
            aria-pressed={picked === i}
            aria-label={`${formatDay(t.day)}, ${t.logged ? `${fmtInt(t.n.kcal)} kcal` : "nothing logged"}`}
            onClick={() => (picked === i && !future ? onOpen(t.day) : onPick(i))}
          >
            <span className="tower-pile" aria-hidden="true">
              {Array.from({ length: count }, (_, k) => {
                const up = count - 1 - k; // the first plate is at the bottom
                const kind = kinds[i][Math.min(kinds[i].length - 1, Math.floor(((up + 0.5) / count) * kinds[i].length))] ?? KINDS.length - 1;
                return <i key={up} className={`bg-${KINDS[kind]}`} style={{ "--i": up } as CSSProperties} />;
              })}
            </span>
            <span className="tower-letter" aria-hidden="true">
              {weekdayLetter(t.day)}
            </span>
            <span className="tower-kcal num" aria-hidden="true">
              {t.logged ? fmtInt(t.n.kcal) : "-"}
            </span>
          </button>
        );
      })}
    </div>
  );
}
