/**
 * DayStage.tsx - the Today scene on the stage: the body fills with the food of the day, the arms rise with the two goals,
 * and the sun is the time. Food planned for the day stands on the body as outlines until it is ticked.
 * This part draws nothing itself; it tells the stage what to show and puts labels over it.
 */
import { useEffect, useRef, useState } from "react";
import { addDays } from "../lib/dates";
import { fmtG, fmtInt } from "../lib/format";
import { motionAllowed } from "../lib/motion";
import { sumNutrients } from "../lib/nutrition";
import type { Targets } from "../lib/targets";
import { text } from "../lib/text";
import type { LogEntry, NutrientTotals } from "../lib/types";
import { ChevronLeft, ChevronRight } from "../components/Icons";
import { clockText, dayPart, MEAL_HOUR } from "../figure/light";
import type { Vec3 } from "../figure/maths";
import { daySlices, energyMix, KINDS, type Arrangement } from "../figure/mix";
import type { Feeling } from "../figure/mood";
import { FILL_OF, SLICES } from "../figure/skeleton";
import type { SliceItem } from "../figure/slices";
import { StageOverlay, useScene, useStage } from "../figure/Stage";
import { StageTip } from "../figure/StageTip";
import { arcPoint, SunArc, type SunMark } from "../figure/SunArc";
import type { Focus } from "../figure/world";
import { MEALS } from "./LogSheets";

/** A point of the stage where the next new slices come from (a tapped or dropped food). */
export interface Birth {
  x: number;
  y: number;
  at: number; // performance.now()
}
const BIRTH_MS = 2500;

interface Props {
  day: string;
  isToday: boolean;
  onDayChange: (day: string) => void;
  entries: LogEntry[]; // everything eaten on the day
  shown: LogEntry[]; // what is eaten at the sun's hour
  planned: LogEntry[]; // planned food to show as outlines (none while the sun is held back)
  lastDay: string; // the last day the arrow goes to: four weeks ahead
  feeling: Feeling; // the face of the figure, and the same in words
  totals: NutrientTotals; // of `entries`
  shownTotals: NutrientTotals;
  targets: Targets;
  by: Arrangement;
  focus: Focus | null;
  onFocus: (focus: Focus | null) => void;
  home: number;
  hour: number;
  onScrub: (hour: number | null) => void;
  birth: React.RefObject<Birth | null>;
}

/** The three kinds a meal has most of, for its little plates on the path of the sun. */
function mealKinds(entries: LogEntry[]): number[] {
  if (entries.length === 0) return [];
  const mix = energyMix(sumNutrients(entries.map((e) => e.nutrients)));
  return KINDS.map((k, i) => ({ i, v: mix[k] }))
    .filter((k) => k.v > 0)
    .sort((a, b) => b.v - a.v)
    .slice(0, 3)
    .map((k) => k.i);
}

export function DayStage(props: Props) {
  const { day, isToday, onDayChange, entries, shown, planned, lastDay, feeling, totals, shownTotals, targets, by, focus, onFocus, home, hour, onScrub, birth } = props;
  const { size, clock, setFlat, setHour, scene } = useStage();
  const [touched, setTouched] = useState(-1);
  const share = (value: number, target: number) => (target > 0 ? value / target : 0);
  const left = Math.round(targets.kcal - totals.kcal);
  const plannedKcal = planned.reduce((s, e) => s + e.nutrients.kcal, 0);
  const label =
    `${fmtInt(totals.kcal)} kcal eaten of ${fmtInt(targets.kcal)}. ${left < 0 ? `${fmtInt(-left)} kcal over` : `${fmtInt(left)} kcal left`}. ` +
    `Protein ${Math.round(Math.min(share(totals.protein, targets.protein), 1) * 100)}%, fibre ${Math.round(Math.min(share(totals.fiber, targets.fiber), 1) * 100)}%.` +
    (planned.length ? ` ${fmtInt(plannedKcal)} kcal planned, shown as outlines.` : "") +
    (feeling.words ? ` The figure feels: ${feeling.words}` : "");

  const world = useScene("today", {
    label,
    handlers: {
      hover: setTouched,
      tap: (slot) => {
        const slice = slot >= 0 ? world?.slices.onPlace(FILL_OF[slot]) : null;
        const same = slice && focus && "food" in focus && focus.food === slice.food;
        onFocus(slice && !same ? { food: slice.food } : null);
      },
    },
  });

  // the face follows the day (again after the stage changed scene: a new scene starts with a plain face)
  useEffect(() => {
    if (!world) return;
    world.face = feeling.mood;
    world.wake();
  }, [world, feeling.mood, scene]);

  // the light of this hour; the clock takes over again when the screen is left
  useEffect(() => setHour(isToday && hour >= home ? null : hour), [hour, home, isToday, setHour]);
  useEffect(() => () => setHour(null), [setHour]);

  // where slices come from and where they go: the tapped food, or the meal on the path of the sun
  const mealOf = useRef(new Map<string, LogEntry["meal"]>());
  useEffect(() => {
    for (const e of [...entries, ...planned]) mealOf.current.set(e.id, e.meal);
  }, [entries, planned]);
  useEffect(() => {
    if (!world) return;
    const list = daySlices(shown, targets.kcal, by, planned);
    const sky = (item: SliceItem): Vec3 => {
      const [x, y] = arcPoint(size, dayPart(MEAL_HOUR[mealOf.current.get(item.food) ?? "lunch"]));
      return world.camera.unproject(x, y, 0.1);
    };
    const b = birth.current;
    const from = b && performance.now() - b.at < BIRTH_MS ? () => world.camera.unproject(b.x, b.y, 0.35) : sky;
    if (world.slices.items.size !== list.length) birth.current = null; // used up by this change
    world.slices.set(list, { from, to: sky, still: !motionAllowed() });
    world.setGoals(share(shownTotals.fiber, targets.fiber), share(shownTotals.protein, targets.protein));
    setFlat({
      kinds: list.map((s) => s.kind),
      planned: list.filter((s) => s.planned).length,
      left: Math.min(share(shownTotals.fiber, targets.fiber), 1),
      right: Math.min(share(shownTotals.protein, targets.protein), 1),
      face: feeling.mood,
    });
    // the size only matters for where a slice starts: a resized window must not start it all again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, shown, planned, by, targets, shownTotals, feeling.mood]);

  useEffect(() => world?.setFocus(focus), [world, focus, shown, by]);

  const marks: SunMark[] = MEALS.map(({ value }) => ({ meal: value, kinds: mealKinds(entries.filter((e) => e.meal === value)) }));
  const slice = touched >= 0 ? world?.slices.onPlace(FILL_OF[touched]) : null;
  const entry = slice && [...entries, ...planned].find((e) => e.id === slice.food);
  const count = slice ? [...(world?.slices.items.values() ?? [])].filter((s) => s.food === slice.food).length : 0;

  return (
    <>
      <SunArc home={home} restLabel={isToday ? clockText(clock) : null} hour={hour} marks={marks} hint={entries.length > 0} onScrub={onScrub} />
      <StageOverlay>
        <button type="button" className="icon-btn stage-btn left" aria-label="Previous day" onClick={() => onDayChange(addDays(day, -1))}>
          <ChevronLeft />
        </button>
        <button type="button" className="icon-btn stage-btn right" aria-label="Next day" onClick={() => onDayChange(addDays(day, 1))} disabled={day >= lastDay}>
          <ChevronRight />
        </button>
        <Goal side="left" kind="fiber" value={shownTotals.fiber} target={targets.fiber} word="fibre" />
        <Goal side="right" kind="protein" value={shownTotals.protein} target={targets.protein} word="protein" />
      </StageOverlay>
      <StageTip slot={touched}>
        {entry && slice ? (
          <>
            {entry.name}
            <small>{fmtInt(entry.nutrients.kcal)} kcal{entry.planned ? ", planned" : ""}</small>
            <small>{text.slices.count(count)}</small>
            <small>
              <i className={`key ${KINDS[slice.kind]}`} />
              {text.slices.kinds[KINDS[slice.kind]]}
            </small>
          </>
        ) : (
          <>
            {text.slices.free}
            <small>{left > 0 ? `${fmtInt(left)} kcal left` : text.slices.freeSmall(SLICES)}</small>
          </>
        )}
      </StageTip>
    </>
  );
}

/** A goal next to the plinth: the hoop in its colour, and how far the hand is. The towers say the same in words. */
function Goal({ side, kind, value, target, word }: { side: "left" | "right"; kind: "fiber" | "protein"; value: number; target: number; word: string }) {
  return (
    <div className={`goal ${side} ${kind}${value >= target ? " done" : ""}`} aria-hidden="true">
      <i />
      <b>{fmtG(value)}</b>
      <span>
        of {fmtG(target)}
        <br />
        {word}
      </span>
    </div>
  );
}
