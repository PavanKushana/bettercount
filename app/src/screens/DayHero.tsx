/**
 * DayHero.tsx - the top of Today, under the stage: the day, the calories as a big cut number, and what the touched
 * slice belongs to. The switch arranges the slices as they were eaten, or by nutrient.
 */
import { formatDay } from "../lib/dates";
import { fmtInt } from "../lib/format";
import type { Targets } from "../lib/targets";
import { text } from "../lib/text";
import type { LogEntry, NutrientTotals } from "../lib/types";
import { CutNumber } from "../components/CutText";
import { Segmented } from "../components/ui";
import { clockText } from "../figure/light";
import { daySlices, type Arrangement } from "../figure/mix";
import type { Focus } from "../figure/world";
import { mealLabel } from "./LogSheets";

interface Props {
  day: string;
  title: string; // "Today", "Yesterday" or the date
  shown: LogEntry[];
  shownTotals: NutrientTotals;
  targets: Targets;
  scrub: number | null; // the hour the sun is held at
}

/** The day, the number, and what is left. */
export function DayNumber({ day, title, shownTotals, targets, scrub }: Omit<Props, "shown">) {
  const left = Math.round(targets.kcal - shownTotals.kcal);
  const over = left < 0;
  const date = formatDay(day);
  return (
    <section className="day-hero" aria-label={text.slices.title}>
      <div>
        <div className="day-title">
          <h1 className="h2">{title}</h1>
          {title !== date && <span className="small muted">{date}</span>}
        </div>
        <CutNumber className="day-number" value={shownTotals.kcal} format={fmtInt} />
        <p className="day-word">kcal {scrub === null ? "eaten" : `until ${clockText(scrub)}`}</p>
      </div>
      <div className="day-left">
        <b className="num">{fmtInt(Math.abs(left))}</b>
        <span className={over ? "over" : undefined}>{over ? "kcal over" : "kcal left"}</span>
        <span className="small muted">of {fmtInt(targets.kcal)}</span>
      </div>
    </section>
  );
}

interface NoteProps {
  shown: LogEntry[];
  targets: Targets;
  focus: Focus | null;
  by: Arrangement;
  onBy: (by: Arrangement) => void;
}

/** The sentence about the touched slice, and the switch. */
export function SliceNote({ shown, targets, focus, by, onBy }: NoteProps) {
  const picked = focus && "food" in focus ? shown.find((e) => e.id === focus.food) : undefined;
  const slices = picked ? daySlices(shown, targets.kcal).filter((s) => s.food === picked.id).length : 0;
  return (
    <div className="slice-note-box">
      <p className="slice-note" aria-live="polite">
        {picked ? (
          <>
            <b>{picked.name}</b>, {mealLabel(picked.meal).toLowerCase()}: {text.slices.count(slices)} ({fmtInt(picked.nutrients.kcal)} kcal)
          </>
        ) : shown.length === 0 ? (
          text.slices.empty
        ) : (
          text.slices.hint
        )}
      </p>
      {shown.length > 0 && (
        <Segmented
          label={text.slices.arrange}
          hideLabel
          value={by}
          onChange={onBy}
          options={[
            { value: "eaten", label: text.slices.byEaten },
            { value: "nutrient", label: text.slices.byNutrient },
          ]}
        />
      )}
    </div>
  );
}
