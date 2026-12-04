/**
 * Today.tsx - the main screen: the figure with the day's food (on the stage), the calories, foods to add with one tap,
 * four towers, the limits line, ideas, drinks, the 4 meals with what you logged, and (below the meals) vitamins and
 * minerals with your supplements. "Clear" removes a meal or a day in one go.
 * The arrows on the stage move to other days, up to four weeks ahead. Food put on a later day is planned food:
 * outlines on the figure, counted only after "Ate it" on its day. "Plan ahead" copies a day or a meal to other days.
 * On wide screens the stage stays on the left.
 */
import { useLiveQuery } from "dexie-react-hooks";
import gsap from "gsap";
import { useEffect, useMemo, useRef, useState } from "react";
import { confirmPlanned, copyMeal, db, deleteEntry, entriesForDay, plannedForDay, restoreEntries, supplementLogsForDay, unconfirmPlanned, waterForDay } from "../db";
import { addDays, formatDay, lastPlanDay, mealForTime, todayKey } from "../lib/dates";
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
import { CheckIcon, CloseIcon, CopyIcon, PlusIcon, TrashIcon } from "../components/Icons";
import { NutrientMeters, type MeterMacro } from "../components/Meters";
import { eatenHour, homeHour } from "../figure/light";
import { dayFeeling, type Feeling } from "../figure/mood";
import { KINDS, type Arrangement } from "../figure/mix";
import { useStage } from "../figure/Stage";
import type { Focus } from "../figure/world";
import { FoodPicture, FoodStack } from "../pictures/FoodStack";
import { ClearSheet } from "./ClearSheet";
import { DayNumber, SliceNote } from "./DayHero";
import { DayPlanSheet } from "./DayPlan";
import { DayStage, type Birth } from "./DayStage";
import { IdeasCard } from "./Ideas";
import { CalendarSheet } from "./Calendar";
import { AddFoodSheet, EntrySheet, MEALS } from "./LogSheets";
import { MicrosCard, MicroWarnings } from "./Micros";
import { PlanAheadSheet } from "./PlanAhead";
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
  const planned = useLiveQuery(() => plannedForDay(day), [day], EMPTY);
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
  const [planning, setPlanning] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const [dayPlan, setDayPlan] = useState(false);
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
  const ahead = day > today; // a day still to come: everything on it is planned
  const home = homeHour(isToday, clock);
  // what is eaten at the sun's hour. Everything, while the sun rests.
  const shown = useMemo(() => (scrub === null ? entries : entries.filter((e) => eatenHour(e.meal, home) <= scrub + 0.001)), [entries, scrub, home]);
  const totals = useMemo(() => sumNutrients(entries.map((e) => e.nutrients)), [entries]);
  const shownTotals = useMemo(() => (shown === entries ? totals : sumNutrients(shown.map((e) => e.nutrients))), [shown, entries, totals]);
  const plannedTotals = useMemo(() => sumNutrients(planned.map((e) => e.nutrients)), [planned]);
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
  const title = isToday ? "Today" : day === addDays(today, -1) ? "Yesterday" : day === addDays(today, 1) ? "Tomorrow" : formatDay(day);
  const lifted = focus && "kind" in focus ? (KINDS[focus.kind] as MeterMacro["key"]) : null;
  // how the figure feels: about the food up to the sun's hour (a past day at rest: the whole day)
  const feeling: Feeling = ahead ? { mood: "plain", words: null } : dayFeeling(shownTotals, targets, isToday ? (scrub ?? clock) : scrub);
  // "Plan my day" plans what is still open: the targets minus what is eaten or planned, in the meals that are empty
  const open = (key: "kcal" | "protein" | "fat" | "fiber" | "carbs") => Math.max(0, targets[key] - totals[key] - plannedTotals[key]);
  const planGoal = { kcal: open("kcal"), protein: open("protein"), fat: open("fat"), fiber: open("fiber"), carbs: open("carbs") };
  const filledMeals = MEALS.map((m) => m.value).filter((m) => entries.some((e) => e.meal === m) || planned.some((e) => e.meal === m));

  /** "Same as yesterday": copies yesterday's entries of one meal to this day. */
  async function repeatMeal(meal: Meal) {
    const n = await copyMeal(addDays(day, -1), meal, day);
    showToast(`Copied ${n} item${n === 1 ? "" : "s"} from yesterday`);
  }

  /** "Ate it": planned food becomes eaten food, with one Undo. */
  async function tick(list: LogEntry[]) {
    if (!list.length) return;
    await confirmPlanned(list.map((e) => e.id));
    const ids = list.map((e) => e.id);
    showToast(list.length === 1 ? `Ate ${list[0].name}` : `Ate ${list.length} planned items`, { label: "Undo", run: () => void unconfirmPlanned(ids) });
  }

  /** "Skip": the planned food was not eaten, so it goes, with Undo. */
  async function skip(e: LogEntry) {
    await deleteEntry(e.id);
    showToast(`Skipped ${e.name}`, { label: "Undo", run: () => void restoreEntries([e]) });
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
        planned={scrub === null ? planned : EMPTY}
        lastDay={lastPlanDay(today)}
        feeling={feeling}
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
      <DayNumber day={day} title={title} shownTotals={ahead ? plannedTotals : shownTotals} plannedKcal={plannedTotals.kcal} ahead={ahead} targets={targets} scrub={scrub} feeling={feeling.words} onCalendar={() => setCalendar(true)} />
      <QuickRow day={day} meal={isToday ? mealForTime() : "lunch"} left={left} birth={birth} />
      <NutrientMeters
        macros={dayMacros(ahead ? plannedTotals : shownTotals, targets)}
        day={loaded?.day === day ? day : null}
        lifted={lifted}
        onLift={(key) => setFocus(key === null ? null : { kind: KINDS.indexOf(key) })}
        onCheer={(both) => world?.cheer(both)}
      />
      <SliceNote shown={shown} targets={targets} focus={focus} by={by} onBy={setBy} />

      {!ahead && <div className="limits" aria-label="Daily limits">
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
      </div>}
      {missingFibre > 0 && <p className="small muted">{text.fibreMissing(missingFibre)}</p>}
      {quickCount > 0 && <p className="small muted">{text.quickMissing(quickCount)}</p>}
      <MicroWarnings warnings={microWarnings} />

      {isToday && profile?.planChosen !== false && <IdeasCard day={day} meal={mealForTime()} left={left} onPlanDay={() => setDayPlan(true)} />}
      {ahead && profile?.planChosen !== false && (
        <section className="ideas-card stack-sm" aria-labelledby="plan-day-title">
          <div className="spread">
            <h2 className="h2" id="plan-day-title">Plan this day</h2>
            <button type="button" className="btn btn-sm" onClick={() => setDayPlan(true)}>
              Plan my day
            </button>
          </div>
          <p className="small">A whole day of food for your targets, from the foods you like.</p>
        </section>
      )}

      {!ahead && <WaterCard day={day} tapped={water ?? 0} fromFood={fromFood} />}

      <div className="spread">
        <h2 className="h2">Meals</h2>
        <div className="row">
          {entries.length + planned.length > 0 && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setPlanning(true)}>
              <CopyIcon size={18} /> Plan ahead
            </button>
          )}
          {anythingLogged && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setClearing(true)}>
              <TrashIcon size={18} /> Clear
            </button>
          )}
        </div>
      </div>
      {planned.length > 0 && (
        <div className="planned-note plate">
          <p className="small">
            {ahead ? "Planned for this day" : "Planned and not ticked yet"}: {planned.length} item{planned.length === 1 ? "" : "s"}, {fmtInt(plannedTotals.kcal)} kcal.{" "}
            {ahead ? "Tick them on the day you eat them." : "They count when you tick them."}
          </p>
          {!ahead && (
            <button type="button" className="btn btn-sm" onClick={() => void tick(planned)}>
              <CheckIcon size={18} /> Ate all ({planned.length})
            </button>
          )}
        </div>
      )}

      <div className="meals" ref={meals}>
        {MEALS.map(({ value: meal, label }) => {
          const items = entries.filter((e) => e.meal === meal);
          const plans = planned.filter((e) => e.meal === meal);
          const kcal = items.reduce((s, e) => s + e.nutrients.kcal, 0);
          const plannedKcal = plans.reduce((s, e) => s + e.nutrients.kcal, 0);
          const yesterdayCount = yesterday.filter((e) => e.meal === meal).length;
          return (
            <section className={items.length || plans.length ? "meal plate has-food" : "meal plate"} key={meal} data-meal={meal} aria-label={label}>
              <div className="meal-header">
                <h3 className="h3">{label}</h3>
                {items.length > 0 && <span className="meal-kcal">{fmtInt(kcal)} kcal</span>}
                {plans.length > 0 && <span className="meal-kcal planned-kcal">{fmtInt(plannedKcal)} kcal planned</span>}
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
              {plans.map((e) => (
                <div className="planned-row" key={e.id}>
                  <button type="button" className="entry-row" onClick={() => setEditing(e)} aria-label={`${e.name}, ${e.amountLabel}, planned`}>
                    {e.kind === "food" ? <FoodPicture foodId={e.refId} n={e.nutrients} size={42} /> : <FoodStack n={e.nutrients} size={42} />}
                    <span className="grow">
                      <span className="title">{e.name}</span>
                      <span className="sub">{e.amountLabel} · planned</span>
                    </span>
                    <span className="end">
                      <b>{fmtInt(e.nutrients.kcal)}</b> kcal
                    </span>
                  </button>
                  {!ahead && (
                    <button type="button" className="icon-btn" aria-label={`Ate it: ${e.name}`} onClick={() => void tick([e])}>
                      <CheckIcon />
                    </button>
                  )}
                  <button type="button" className="icon-btn" aria-label={`Skip: ${e.name}`} onClick={() => void skip(e)}>
                    <CloseIcon size={18} />
                  </button>
                </div>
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

      {!ahead && <MicrosCard day={day} micros={micros} logs={supplementLogs} missingCount={missingMicros} />}

      <p className="small muted today-note">Estimates for healthy adults, not medical advice.</p>

      <button type="button" className="fab" aria-label="Add food" onClick={() => setAdding(isToday ? mealForTime() : "lunch")}>
        <PlusIcon size={28} />
      </button>

      {adding && <AddFoodSheet day={day} initialMeal={adding} onClose={() => setAdding(null)} />}
      {editing && <EntrySheet entry={editing} onClose={() => setEditing(null)} />}
      {planning && <PlanAheadSheet day={day} food={[...entries, ...planned]} onClose={() => setPlanning(false)} />}
      {calendar && <CalendarSheet day={day} onPick={onDayChange} onClose={() => setCalendar(false)} />}
      {dayPlan && <DayPlanSheet day={day} goal={planGoal} filled={filledMeals} whole={entries.length + planned.length === 0} onClose={() => setDayPlan(false)} />}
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
          entries={[...entries, ...planned]}
          waterMl={water ?? 0}
          supplementCount={supplementLogs.length}
          beforeClear={sweep}
          onClose={() => setClearing(false)}
        />
      )}
    </div>
  );
}
