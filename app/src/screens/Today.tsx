/**
 * Today.tsx - the main screen: the day's dial and four meters, the limits line, the 4 meals with what you logged,
 * and (below the meals) vitamins and minerals with your supplements.
 * The arrows at the top move to other days (not into the future).
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { copyMeal, entriesForDay, supplementLogsForDay } from "../db";
import { addDays, formatDay, mealForTime, todayKey } from "../lib/dates";
import { fmtG, fmtInt } from "../lib/format";
import { dayMicros, hasMicroData, upperLimitWarnings } from "../lib/micros";
import { sumNutrients } from "../lib/nutrition";
import type { Targets } from "../lib/targets";
import type { LogEntry, Meal, Nutrients, SupplementLog } from "../lib/types";
import { useAppData } from "../state/AppData";
import { ChevronLeft, ChevronRight, CopyIcon, PlusIcon } from "../components/Icons";
import { DayDial } from "../components/Dial";
import { NutrientMeters, type MeterMacro } from "../components/Meters";
import { AddFoodSheet, EntrySheet, MEALS } from "./LogSheets";
import { MicrosCard, MicroWarnings } from "./Micros";

/** The 4 meters for a day: the two goals first (protein, fibre), then the two limits (fat, carbs). */
export function dayMacros(eaten: Nutrients, t: Targets): MeterMacro[] {
  return [
    { key: "protein", label: "Protein", value: eaten.protein, target: t.protein, goodWhenOver: true },
    { key: "fiber", label: "Fibre", value: eaten.fiber, target: t.fiber, goodWhenOver: true },
    { key: "fat", label: "Fat", value: eaten.fat, target: t.fat, goodWhenOver: false },
    { key: "carbs", label: "Carbs", value: eaten.carbs, target: t.carbs, goodWhenOver: false },
  ];
}

const EMPTY: LogEntry[] = [];
const NO_SUPPLEMENT_LOGS: SupplementLog[] = [];

export function Today({ day, onDayChange }: { day: string; onDayChange: (d: string) => void }) {
  const { targets, microTargets, showToast } = useAppData();
  const entries = useLiveQuery(() => entriesForDay(day), [day], EMPTY);
  const supplementLogs = useLiveQuery(() => supplementLogsForDay(day), [day], NO_SUPPLEMENT_LOGS);
  const yesterday = useLiveQuery(() => entriesForDay(addDays(day, -1)), [day], EMPTY);
  const [adding, setAdding] = useState<Meal | null>(null);
  const [editing, setEditing] = useState<LogEntry | null>(null);

  if (!targets) return null;
  const today = todayKey();
  const isToday = day === today;
  const totals = sumNutrients(entries.map((e) => e.nutrients));
  const satOver = (totals.satFat ?? 0) > targets.satFatMax;
  const saltOver = (totals.salt ?? 0) > targets.saltMax;
  const micros = dayMicros(entries.map((e) => e.nutrients), supplementLogs);
  const microWarnings = microTargets ? upperLimitWarnings(micros, microTargets) : [];
  const missingMicros = entries.filter((e) => !hasMicroData(e.nutrients)).length;

  /** "Same as yesterday": copies yesterday's entries of one meal to this day. */
  async function repeatMeal(meal: Meal) {
    const n = await copyMeal(addDays(day, -1), meal, day);
    showToast(`Copied ${n} item${n === 1 ? "" : "s"} from yesterday`);
  }

  return (
    <div className="screen has-fab">
      <header className="screen-header">
        <button type="button" className="icon-btn" aria-label="Previous day" onClick={() => onDayChange(addDays(day, -1))}>
          <ChevronLeft />
        </button>
        <div style={{ textAlign: "center" }}>
          <h1 className="h1">{isToday ? "Today" : day === addDays(today, -1) ? "Yesterday" : formatDay(day)}</h1>
          <p className="small muted">{isToday || day === addDays(today, -1) ? formatDay(day) : " "}</p>
        </div>
        <button type="button" className="icon-btn" aria-label="Next day" onClick={() => onDayChange(addDays(day, 1))} disabled={day >= today}>
          <ChevronRight />
        </button>
      </header>

      <DayDial kcal={totals.kcal} kcalTarget={targets.kcal} />
      <NutrientMeters macros={dayMacros(totals, targets)} />

      <div className="limits" aria-label="Daily limits">
        <span className={satOver ? "over" : undefined}>
          Sat. fat <b>{fmtG(totals.satFat ?? 0)}</b> of max {fmtG(targets.satFatMax)}
          {satOver && " (over)"}
        </span>
        <span className={saltOver ? "over" : undefined}>
          Salt <b>{fmtG(totals.salt ?? 0)}</b> of max {fmtG(targets.saltMax)}
          {saltOver && " (over)"}
        </span>
        <span>
          Sugar <b>{fmtG(totals.sugar ?? 0)}</b>
        </span>
      </div>

      <MicroWarnings warnings={microWarnings} />

      {MEALS.map(({ value: meal, label }) => {
        const items = entries.filter((e) => e.meal === meal);
        const kcal = items.reduce((s, e) => s + e.nutrients.kcal, 0);
        const yesterdayCount = yesterday.filter((e) => e.meal === meal).length;
        return (
          <section className="meal" key={meal} aria-label={label}>
            <div className="meal-header">
              <h2 className="h3">{label}</h2>
              {items.length > 0 && <span className="meal-kcal">{fmtInt(kcal)} kcal</span>}
              <button
                type="button"
                className="icon-btn"
                aria-label={`Add to ${label.toLowerCase()}`}
                style={items.length === 0 ? { marginLeft: "auto" } : undefined}
                onClick={() => setAdding(meal)}
              >
                <PlusIcon />
              </button>
            </div>
            {items.map((e) => (
              <button type="button" className="entry-row" key={e.id} onClick={() => setEditing(e)}>
                <span className="grow">
                  <span className="title" style={{ display: "block" }}>
                    {e.name}
                  </span>
                  <span className="sub">{e.amountLabel}</span>
                </span>
                <span className="end">
                  <b>{fmtInt(e.nutrients.kcal)}</b> kcal
                  <span className="sub" style={{ display: "block" }}>
                    {fmtG(e.nutrients.protein)} protein
                  </span>
                </span>
              </button>
            ))}
            {items.length === 0 && yesterdayCount > 0 && (
              <button type="button" className="btn btn-sm btn-ghost" style={{ marginBottom: 6, paddingLeft: 0 }} onClick={() => void repeatMeal(meal)}>
                <CopyIcon size={18} /> Same as yesterday ({yesterdayCount})
              </button>
            )}
          </section>
        );
      })}

      <MicrosCard day={day} micros={micros} logs={supplementLogs} missingCount={missingMicros} />

      <p className="small muted" style={{ textAlign: "center" }}>
        Estimates for healthy adults, not medical advice.
      </p>

      <button type="button" className="fab" aria-label="Add food" onClick={() => setAdding(isToday ? mealForTime() : "lunch")}>
        <PlusIcon size={28} />
      </button>

      {adding && <AddFoodSheet day={day} initialMeal={adding} onClose={() => setAdding(null)} />}
      {editing && <EntrySheet entry={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
