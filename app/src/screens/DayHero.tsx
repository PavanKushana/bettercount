/**
 * DayHero.tsx - the top of Today: the calories left as a big number, and the day's flower.
 * A tap on a seed says which food it came from; the switch arranges the seeds by nutrient or by meal.
 */
import { useEffect, useMemo, useState } from "react";
import { fmtInt } from "../lib/format";
import type { Targets } from "../lib/targets";
import { text } from "../lib/text";
import type { LogEntry, NutrientTotals } from "../lib/types";
import { RollNumber } from "../components/RollNumber";
import { DayFlower } from "../seeds/DayFlower";
import { arrange, daySeeds, KCAL_PER_SEED, type Arrangement } from "../seeds/mix";
import { mealLabel } from "./LogSheets";

interface Props {
  day: string;
  entries: LogEntry[];
  totals: NutrientTotals;
  targets: Targets;
}

export function DayHero({ day, entries, totals, targets }: Props) {
  const [by, setBy] = useState<Arrangement>("nutrient");
  const [focus, setFocus] = useState<string | null>(null);
  useEffect(() => setFocus(null), [day]);

  const targetSeeds = Math.max(Math.round(targets.kcal / KCAL_PER_SEED), 1);
  const seeds = useMemo(() => arrange(daySeeds(entries), by), [entries, by]);
  const left = Math.round(targets.kcal - totals.kcal);
  const over = left < 0;
  const share = (value: number, target: number) => (target > 0 ? value / target : 0);
  const picked = entries.find((e) => e.id === focus);

  const label =
    `${fmtInt(totals.kcal)} kcal eaten of ${fmtInt(targets.kcal)}. ${over ? `${fmtInt(-left)} kcal over` : `${fmtInt(left)} kcal left`}. ` +
    `Protein ${Math.round(Math.min(share(totals.protein, targets.protein), 1) * 100)}%, fibre ${Math.round(Math.min(share(totals.fiber, targets.fiber), 1) * 100)}%.`;

  return (
    <section className="day-hero" aria-label={text.flower.title}>
      <div className="day-left">
        <RollNumber className="day-number" text={fmtInt(Math.abs(left))} />
        <span className={over ? "day-word over" : "day-word"}>{over ? "kcal over" : "kcal left"}</span>
      </div>
      <p className="day-eaten num">
        <b>{fmtInt(totals.kcal)}</b> eaten
        <span>of {fmtInt(targets.kcal)}</span>
      </p>
      <DayFlower
        seeds={seeds}
        targetSeeds={targetSeeds}
        protein={share(totals.protein, targets.protein)}
        fiber={share(totals.fiber, targets.fiber)}
        label={label}
        focus={focus}
        onPick={setFocus}
      />
      <p className="flower-note" aria-live="polite">
        {picked ? (
          <>
            <b>{picked.name}</b>, {mealLabel(picked.meal).toLowerCase()}: {text.flower.seeds(seeds.filter((s) => s.entryId === picked.id).length)} ({fmtInt(picked.nutrients.kcal)} kcal)
          </>
        ) : entries.length === 0 ? (
          text.flower.empty
        ) : (
          text.flower.hint
        )}
      </p>
      {entries.length > 0 && (
        <div className="flower-switch" role="radiogroup" aria-label={text.flower.arrange}>
          {(["nutrient", "meal"] as const).map((a) => (
            <button key={a} type="button" role="radio" className="chip" aria-checked={by === a} onClick={() => setBy(a)}>
              {a === "nutrient" ? text.flower.byNutrient : text.flower.byMeal}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
