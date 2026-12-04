/**
 * PlanAhead.tsx - "Plan ahead": copies the food of a day, or of one meal, to other days as planned food.
 * Planned food counts nowhere until it is ticked "Ate it" on its day. Quick choices (tomorrow, the next 7 days,
 * the same weekday for 4 weeks) or any days of the next four weeks, one by one.
 */
import { useMemo, useState } from "react";
import { deleteEntries, planCopies } from "../db";
import { addDays, fromDayKey, lastPlanDay, todayKey, weekdayShort } from "../lib/dates";
import type { LogEntry, Meal } from "../lib/types";
import { useAppData } from "../state/AppData";
import { Chips, Sheet } from "../components/ui";
import { MEALS } from "./LogSheets";

type Scope = "day" | Meal;

interface Props {
  day: string;
  food: LogEntry[]; // everything on the day: eaten and planned
  onClose: () => void;
}

/** "Thu 4" for a day chip. */
function dayChip(key: string): string {
  return `${weekdayShort(key)} ${fromDayKey(key).getDate()}`;
}

export function PlanAheadSheet({ day, food, onClose }: Props) {
  const { showToast } = useAppData();
  const today = todayKey();
  const meals = MEALS.filter((m) => food.some((e) => e.meal === m.value));
  const [scope, setScope] = useState<Scope>("day");
  const [picked, setPicked] = useState<string[]>([]);

  // the days that can get the copy: from today to four weeks ahead, not the day itself
  const days = useMemo(() => {
    const out: string[] = [];
    for (let d = today; d <= lastPlanDay(today); d = addDays(d, 1)) if (d !== day) out.push(d);
    return out;
  }, [today, day]);
  const items = scope === "day" ? food : food.filter((e) => e.meal === scope);
  const next = (n: number) => days.filter((d) => d > day).slice(0, n);
  const sameWeekday = days.filter((d) => d > day && fromDayKey(d).getDay() === fromDayKey(day).getDay()).slice(0, 4);

  /** Turns one day on or off. */
  function toggle(d: string) {
    setPicked((list) => (list.includes(d) ? list.filter((x) => x !== d) : [...list, d].sort()));
  }

  /** Makes the copies and offers Undo. */
  async function copy() {
    if (!items.length || !picked.length) return;
    const ids = await planCopies(items, picked);
    onClose();
    showToast(`Planned ${items.length} item${items.length === 1 ? "" : "s"} on ${picked.length} day${picked.length === 1 ? "" : "s"}`, {
      label: "Undo",
      run: () => void deleteEntries(ids),
    });
  }

  return (
    <Sheet
      title="Plan ahead"
      onClose={onClose}
      tall
      footer={
        <button type="button" className="btn btn-primary btn-block" disabled={!picked.length || !items.length} onClick={() => void copy()}>
          {picked.length ? `Plan on ${picked.length} day${picked.length === 1 ? "" : "s"}` : "Pick the days"}
        </button>
      }
    >
      <p className="small ink-2">The copies are planned food: they show as outlines and count only when you tick "Ate it" on the day.</p>
      <Chips
        label="What"
        value={scope}
        options={[{ value: "day" as Scope, label: "The whole day" }, ...meals.map((m) => ({ value: m.value as Scope, label: m.label }))]}
        onChange={setScope}
      />
      <p className="small muted">{items.length} item{items.length === 1 ? "" : "s"}: {items.map((e) => e.name).join(", ")}</p>
      <div className="field">
        <span className="field-label">To</span>
        <div className="chips">
          <button type="button" className="chip" onClick={() => setPicked(next(1))}>
            {day === today ? "Tomorrow" : "The next day"}
          </button>
          <button type="button" className="chip" onClick={() => setPicked(next(7))}>
            The next 7 days
          </button>
          {sameWeekday.length > 1 && (
            <button type="button" className="chip" onClick={() => setPicked(sameWeekday)}>
              Every {weekdayShort(day)}, 4 weeks
            </button>
          )}
        </div>
      </div>
      <div className="plan-days" role="group" aria-label="Days">
        {days.map((d) => (
          <button key={d} type="button" className="chip" aria-pressed={picked.includes(d)} aria-label={`${dayChip(d)}${d === today ? ", today" : ""}`} onClick={() => toggle(d)}>
            {d === today ? "Today" : dayChip(d)}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

