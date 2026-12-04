/**
 * Calendar.tsx - the month at a glance, to jump to any day without tapping back one day at a time.
 * Every day has a small ring: how full the day was (its calories against the target). A dashed ring = food planned
 * for that day. Under the month: how many days were logged, the average, and how many hit the target.
 * Days can be opened from the first logged month up to four weeks ahead (as far as food can be planned).
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { entriesBetween, plannedBetween } from "../db";
import { addDays, addMonths, formatDay, formatMonth, fromDayKey, lastPlanDay, monthGrid, monthStart, todayKey, weekdayShort, weekDays } from "../lib/dates";
import { fmtInt } from "../lib/format";
import type { LogEntry } from "../lib/types";
import { useAppData } from "../state/AppData";
import { ChevronLeft, ChevronRight } from "../components/Icons";
import { Sheet } from "../components/ui";

const NONE: LogEntry[] = [];
const RING = 2 * Math.PI * 15; // the length of the ring line (radius 15 in a 36 x 36 box)

/** The kcal of every day in a list of entries. */
function kcalByDay(entries: readonly LogEntry[]): Map<string, number> {
  const by = new Map<string, number>();
  for (const e of entries) by.set(e.date, (by.get(e.date) ?? 0) + e.nutrients.kcal);
  return by;
}

interface Props {
  day: string; // the day that is open now
  onPick: (day: string) => void;
  onClose: () => void;
}

export function CalendarSheet({ day, onPick, onClose }: Props) {
  const { targets } = useAppData();
  const today = todayKey();
  const last = lastPlanDay(today);
  const [month, setMonth] = useState(monthStart(day));
  const cells = useMemo(() => monthGrid(month), [month]);
  const first = month;
  const end = addDays(addMonths(month, 1), -1);
  const eaten = useLiveQuery(() => entriesBetween(first, end), [first, end], NONE);
  const planned = useLiveQuery(() => plannedBetween(first, end), [first, end], NONE);
  const eatenKcal = useMemo(() => kcalByDay(eaten), [eaten]);
  const plannedKcal = useMemo(() => kcalByDay(planned), [planned]);
  const target = Math.max(targets?.kcal ?? 1, 1);

  // the month in numbers: only logged days count, like the week
  const logged = [...eatenKcal.values()];
  const average = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : 0;
  const onTarget = logged.filter((k) => Math.abs(k - target) <= target * 0.1).length;

  /** Opens a day and closes the calendar. */
  function open(d: string) {
    onPick(d);
    onClose();
  }

  return (
    <Sheet title="Calendar" onClose={onClose} tall>
      <div className="calendar-head">
        <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft />
        </button>
        <h3 className="h3" aria-live="polite">{formatMonth(month)}</h3>
        <button type="button" className="icon-btn" aria-label="Next month" disabled={addMonths(month, 1) > last} onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRight />
        </button>
      </div>
      <div className="calendar" role="grid" aria-label={formatMonth(month)}>
        <div className="calendar-row" role="row">
          {weekDays(today).map((d) => (
            <span key={d} className="calendar-weekday" role="columnheader">
              {weekdayShort(d)}
            </span>
          ))}
        </div>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <div className="calendar-row" role="row" key={w}>
            {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
              if (!d) return <span key={`gap-${i}`} role="gridcell" />;
              const kcal = eatenKcal.get(d) ?? 0;
              const plan = plannedKcal.get(d) ?? 0;
              const share = Math.min(kcal / target, 1);
              const over = kcal > target * 1.1;
              const words = [
                formatDay(d),
                d === today && "today",
                kcal > 0 ? `${fmtInt(kcal)} kcal, ${Math.round((kcal / target) * 100)}% of the target` : d <= today ? "nothing logged" : "",
                plan > 0 && `${fmtInt(plan)} kcal planned`,
              ].filter(Boolean);
              return (
                <span role="gridcell" key={d}>
                  <button
                    type="button"
                    className={`calendar-day${d === day ? " open" : ""}${d === today ? " today" : ""}${over ? " over" : ""}`}
                    disabled={d > last}
                    aria-current={d === day ? "date" : undefined}
                    aria-label={words.join(", ")}
                    onClick={() => open(d)}
                  >
                    <svg viewBox="0 0 36 36" aria-hidden="true">
                      <circle className="calendar-track" cx="18" cy="18" r="15" />
                      {plan > 0 && <circle className="calendar-plan" cx="18" cy="18" r="15" />}
                      {kcal > 0 && <circle className="calendar-fill" cx="18" cy="18" r="15" strokeDasharray={`${(share * RING).toFixed(1)} ${RING.toFixed(1)}`} />}
                    </svg>
                    <span>{fromDayKey(d).getDate()}</span>
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div className="row calendar-foot">
        <button type="button" className="btn btn-sm" onClick={() => open(today)}>
          Today
        </button>
        <p className="small muted grow">Ring: how full the day was. Dashed: food planned.</p>
      </div>
      <div className="stats">
        <div className="stat">
          <div className="label">Days logged</div>
          <div className="value">{logged.length}</div>
          <div className="sub">in {formatMonth(month).split(" ")[0]}</div>
        </div>
        <div className="stat">
          <div className="label">Average a day</div>
          <div className="value">{logged.length ? fmtInt(average) : "-"}</div>
          <div className="sub">kcal on logged days</div>
        </div>
        <div className="stat">
          <div className="label">On target</div>
          <div className="value">
            {onTarget} <span className="small muted">of {logged.length}</span>
          </div>
          <div className="sub">days within 10% of {fmtInt(target)}</div>
        </div>
      </div>
    </Sheet>
  );
}
