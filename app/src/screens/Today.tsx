/**
 * Today.tsx - the main screen: the figure with the day's food (on the stage), the calories, foods to add with one tap,
 * four towers, the limits line, ideas, drinks, the 4 meals with what you logged, and (below the meals) vitamins and
 * minerals with your supplements. "Clear" removes a meal or a day in one go.
 * The arrows on the stage move to other days (not into the future). On wide screens the stage stays on the left.
 */
import { useLiveQuery } from "dexie-react-hooks";
import gsap from "gsap";
import { useEffect, useMemo, useRef, useState } from "react";
import { copyMeal, db, entriesForDay, supplementLogsForDay, waterForDay } from "../db";
import { addDays, formatDay, mealForTime, todayKey } from "../lib/dates";
import { fmtG, fmtInt } from "../lib/format";
import { dayMicros, hasMicroData, upperLimitWarnings } from "../lib/micros";
import { motionAllowed } from "../lib/motion";
import { sumNutrients } from "../lib/nutrition";
import type { Targets } from "../lib/targets";
import type { LogEntry, Meal, NutrientTotals, SupplementLog } from "../lib/types";
import { isQuick } from "../lib/quick";
import { text } from "../lib/text";
import { waterFromFood } from "../lib/water";
import { useAppData } from "../state/AppData";
import { CopyIcon, PlusIcon, TrashIcon } from "../components/Icons";
import { NutrientMeters, type MeterMacro } from "../components/Meters";
import { eatenHour, homeHour } from "../figure/light";
import { KINDS, type Arrangement } from "../figure/mix";
import { useStage } from "../figure/Stage";
import type { Focus } from "../figure/world";
import { FoodPicture, FoodStack } from "../pictures/FoodStack";
import { ClearSheet } from "./ClearSheet";
import { DayNumber, SliceNote } from "./DayHero";
import { DayStage, type Birth } from "./DayStage";
import { IdeasCard } from "./Ideas";
import { AddFoodSheet, EntrySheet, MEALS } from "./LogSheets";
import { MicrosCard, MicroWarnings } from "./Micros";
import { SaveMealSheet } from "./QuickMeals";
import { QuickRow } from "./QuickRow";
import { WaterCard } from "./WaterCard";

/** The 4 meters for a day: the two goals first (protein, fibre), then the two limits (fat, carbs). */
export function dayMacros(eaten: NutrientTotals, t: Targets): MeterMacro[] {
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
  const { targets, microTargets, profile, showToast, catalog } = useAppData();
  const { world, clock } = useStage();
  // The day comes back together with its entries, so we know which day they belong to while switching
  const loaded = useLiveQuery(async () => ({ day, entries: await entriesForDay(day) }), [day]);
  const entries = loaded?.entries ?? EMPTY;
  const water = useLiveQuery(() => waterForDay(day), [day]); // undefined while it loads
  const anythingLogged = useLiveQuery(
    async () => (await db.entries.count()) + (await db.water.count()) + (await db.supplementLogs.count()) > 0,
    [],
    false,
  );
  const supplementLogs = useLiveQuery(() => supplementLogsForDay(day), [day], NO_SUPPLEMENT_LOGS);
  const yesterday = useLiveQuery(() => entriesForDay(addDays(day, -1)), [day], EMPTY);
  const [adding, setAdding] = useState<Meal | null>(null);
  const [editing, setEditing] = useState<LogEntry | null>(null);
  const [clearing, setClearing] = useState(false);
  const [savingMeal, setSavingMeal] = useState<Meal | null>(null);
  const [by, setBy] = useState<Arrangement>("eaten");
  const [focus, setFocus] = useState<Focus | null>(null);
  const [scrub, setScrub] = useState<number | null>(null); // the hour the sun is held at
  const birth = useRef<Birth | null>(null);
  const meals = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setFocus(null);
    setScrub(null);
  }, [day]);

  const today = todayKey();
  const isToday = day === today;
  const home = homeHour(isToday, clock);
  // what is eaten at the sun's hour. Everything, while the sun rests.
  const shown = useMemo(() => (scrub === null ? entries : entries.filter((e) => eatenHour(e.meal, home) <= scrub + 0.001)), [entries, scrub, home]);
  const totals = useMemo(() => sumNutrients(entries.map((e) => e.nutrients)), [entries]);
  const shownTotals = useMemo(() => (shown === entries ? totals : sumNutrients(shown.map((e) => e.nutrients))), [shown, entries, totals]);
  const fromFood = useMemo(() => waterFromFood(entries, catalog.foodsById), [entries, catalog]);

  // A drink was added on this day (a tap, or juice or milk logged as food): the figure takes a sip
  const drunk = useRef<{ day: string; ml: number } | null>(null);
  useEffect(() => {
    if (water === undefined || loaded?.day !== day) return; // still loading: not a new drink
    const ml = water + fromFood;
    const before = drunk.current;
    drunk.current = { day, ml };
    if (before && before.day === day && ml > before.ml) world?.sip();
  }, [day, loaded, water, fromFood, world]);

  const left = useMemo(
    () => ({
      kcal: (targets?.kcal ?? 0) - totals.kcal,
      protein: Math.max((targets?.protein ?? 0) - totals.protein, 0),
      fiber: Math.max((targets?.fiber ?? 0) - totals.fiber, 0),
    }),
    [targets, totals],
  );

  if (!targets) return null;
  const satOver = (totals.satFat ?? 0) > targets.satFatMax;
  const saltOver = (totals.salt ?? 0) > targets.saltMax;
  const micros = dayMicros(entries.map((e) => e.nutrients), supplementLogs);
  const microWarnings = microTargets ? upperLimitWarnings(micros, microTargets) : [];
  const quickCount = entries.filter(isQuick).length;
  const missingFibre = entries.filter((e) => !isQuick(e) && (e.nutrients.fiber === null || e.nutrients.fiberPartial)).length;
  const missingMicros = entries.filter((e) => !hasMicroData(e.nutrients)).length;
  const title = isToday ? "Today" : day === addDays(today, -1) ? "Yesterday" : formatDay(day);
  const lifted = focus && "kind" in focus ? (KINDS[focus.kind] as MeterMacro["key"]) : null;

  /** "Same as yesterday": copies yesterday's entries of one meal to this day. */
  async function repeatMeal(meal: Meal) {
    const n = await copyMeal(addDays(day, -1), meal, day);
    showToast(`Copied ${n} item${n === 1 ? "" : "s"} from yesterday`);
  }

  /** Sweeps the rows of one meal (or all meals) away before they are removed. */
  async function sweep(meal: Meal | null) {
    const rows = meals.current?.querySelectorAll(meal ? `[data-meal="${meal}"] .entry-row` : ".entry-row");
    if (!rows?.length || !motionAllowed()) return;
    await gsap.to(rows, { x: (i: number) => (i % 2 ? -70 : 70), opacity: 0, duration: 0.34, ease: "power2.in", stagger: { amount: 0.3 } });
  }

  return (
    <div className="screen today has-fab">
      <DayStage
        day={day}
        isToday={isToday}
        onDayChange={onDayChange}
        entries={entries}
        shown={shown}
        totals={totals}
        shownTotals={shownTotals}
        targets={targets}
        by={by}
        focus={focus}
        onFocus={setFocus}
        home={home}
        hour={scrub ?? home}
        onScrub={setScrub}
        birth={birth}
      />
      <DayNumber day={day} title={title} shownTotals={shownTotals} targets={targets} scrub={scrub} />
      <QuickRow day={day} meal={isToday ? mealForTime() : "lunch"} left={left} birth={birth} />
      <NutrientMeters
        macros={dayMacros(shownTotals, targets)}
        day={loaded?.day === day ? day : null}
        lifted={lifted}
        onLift={(key) => setFocus(key === null ? null : { kind: KINDS.indexOf(key) })}
        onCheer={(both) => world?.cheer(both)}
      />
      <SliceNote shown={shown} targets={targets} focus={focus} by={by} onBy={setBy} />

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
      {missingFibre > 0 && <p className="small muted">{text.fibreMissing(missingFibre)}</p>}
      {quickCount > 0 && <p className="small muted">{text.quickMissing(quickCount)}</p>}
      <MicroWarnings warnings={microWarnings} />

      {isToday && profile?.planChosen !== false && <IdeasCard day={day} meal={mealForTime()} left={left} />}

      <WaterCard day={day} tapped={water ?? 0} fromFood={fromFood} />

      <div className="spread">
        <h2 className="h2">Meals</h2>
        {anythingLogged && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setClearing(true)}>
            <TrashIcon size={18} /> Clear
          </button>
        )}
      </div>

      <div className="meals" ref={meals}>
        {MEALS.map(({ value: meal, label }) => {
          const items = entries.filter((e) => e.meal === meal);
          const kcal = items.reduce((s, e) => s + e.nutrients.kcal, 0);
          const yesterdayCount = yesterday.filter((e) => e.meal === meal).length;
          return (
            <section className={items.length ? "meal plate has-food" : "meal plate"} key={meal} data-meal={meal} aria-label={label}>
              <div className="meal-header">
                <h3 className="h3">{label}</h3>
                {items.length > 0 && <span className="meal-kcal">{fmtInt(kcal)} kcal</span>}
                <button
                  type="button"
                  className="icon-btn meal-add"
                  aria-label={`Add to ${label.toLowerCase()}`}
                  onClick={() => setAdding(meal)}
                >
                  <PlusIcon />
                </button>
              </div>
              {items.map((e) => (
                <button type="button" className="entry-row" key={e.id} onClick={() => setEditing(e)}>
                  {e.kind === "food" ? <FoodPicture foodId={e.refId} n={e.nutrients} size={42} /> : <FoodStack n={e.nutrients} size={42} />}
                  <span className="grow">
                    <span className="title">{e.name}</span>
                    <span className="sub">{e.amountLabel}</span>
                  </span>
                  <span className="end">
                    <b>{fmtInt(e.nutrients.kcal)}</b> kcal
                    <span className="sub">{fmtG(e.nutrients.protein)} protein</span>
                  </span>
                </button>
              ))}
              {items.some((e) => !isQuick(e)) && (
                <button type="button" className="link-btn small save-meal" onClick={() => setSavingMeal(meal)}>
                  Save as my meal
                </button>
              )}
              {items.length === 0 && yesterdayCount > 0 && (
                <button type="button" className="btn btn-sm btn-ghost repeat-meal" onClick={() => void repeatMeal(meal)}>
                  <CopyIcon size={18} /> Same as yesterday ({yesterdayCount})
                </button>
              )}
            </section>
          );
        })}
      </div>

      <MicrosCard day={day} micros={micros} logs={supplementLogs} missingCount={missingMicros} />

      <p className="small muted today-note">Estimates for healthy adults, not medical advice.</p>

      <button type="button" className="fab" aria-label="Add food" onClick={() => setAdding(isToday ? mealForTime() : "lunch")}>
        <PlusIcon size={28} />
      </button>

      {adding && <AddFoodSheet day={day} initialMeal={adding} onClose={() => setAdding(null)} />}
      {editing && <EntrySheet entry={editing} onClose={() => setEditing(null)} />}
      {savingMeal && (
        <SaveMealSheet
          entries={entries.filter((e) => e.meal === savingMeal)}
          suggestedName={`My ${MEALS.find((m) => m.value === savingMeal)!.label.toLowerCase()}`}
          onClose={() => setSavingMeal(null)}
        />
      )}
      {clearing && (
        <ClearSheet
          day={day}
          entries={entries}
          waterMl={water ?? 0}
          supplementCount={supplementLogs.length}
          beforeClear={sweep}
          onClose={() => setClearing(false)}
        />
      )}
    </div>
  );
}
