/**
 * Week.tsx - Monday to Sunday at a glance: a field of seven flowers with your target line,
 * how often protein and fibre reached the target, vitamins and minerals (average a day), and your weight trend.
 *
 * Averages only count days where you logged something, so a forgotten day does not pull them down.
 * Note: every day is compared with your CURRENT targets (if you change your profile, old days move too).
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { entriesBetween, supplementLogsBetween, weightsBetween } from "../db";
import { addDays, formatDay, formatWeekRange, todayKey, weekDays } from "../lib/dates";
import { fmtFiber, fmtG, fmtInt } from "../lib/format";
import { dayMicros, upperLimitWarnings } from "../lib/micros";
import { formatWeight, formatWeightChange } from "../lib/units";
import { sumNutrients } from "../lib/nutrition";
import type { LogEntry, NutrientTotals, SupplementLog, WeightEntry } from "../lib/types";
import { unitsOf, useAppData } from "../state/AppData";
import { ChevronLeft, ChevronRight, ScaleIcon } from "../components/Icons";
import { CheckinCard } from "./CheckinCard";
import { WeekMicros } from "./Micros";
import { WeekField, type DayTotal } from "./WeekField";
import { WeightSheet } from "./WeightSheet";
import { WeightTrend } from "./WeightTrend";

/** The weight chart looks back 12 weeks before the shown week. */
const TREND_DAYS = 84;

const NO_ENTRIES: LogEntry[] = [];
const NO_WEIGHTS: WeightEntry[] = [];
const NO_SUPPLEMENT_LOGS: SupplementLog[] = [];

export function Week({ onOpenDay }: { onOpenDay: (day: string) => void }) {
  const { targets, microTargets, profile } = useAppData();
  const { weightUnit } = unitsOf(profile);
  const [anchor, setAnchor] = useState(todayKey());
  const [weighing, setWeighing] = useState(false);
  const days = weekDays(anchor);
  const first = days[0];
  const last = days[6];
  const entries = useLiveQuery(() => entriesBetween(first, last), [first], NO_ENTRIES);
  const weights = useLiveQuery(() => weightsBetween(addDays(first, -TREND_DAYS), last), [first], NO_WEIGHTS);
  const supplementLogs = useLiveQuery(() => supplementLogsBetween(first, last), [first], NO_SUPPLEMENT_LOGS);
  if (!targets) return null;

  const today = todayKey();
  const totals: DayTotal[] = days.map((day) => {
    const list = entries.filter((e) => e.date === day);
    return { day, logged: list.length > 0, n: sumNutrients(list.map((e) => e.nutrients)) };
  });
  const logged = totals.filter((t) => t.logged);
  const avg = (pick: (n: NutrientTotals) => number) => (logged.length ? logged.reduce((s, t) => s + pick(t.n), 0) / logged.length : 0);
  const proteinDays = logged.filter((t) => t.n.protein >= targets.protein).length;
  const fiberDays = logged.filter((t) => t.n.fiber >= targets.fiber).length;
  const kcalDays = logged.filter((t) => Math.abs(t.n.kcal - targets.kcal) <= targets.kcal * 0.1).length;

  // Vitamins and minerals: a day counts when you logged food OR took a supplement
  const microDays = days
    .map((day) => dayMicros(entries.filter((e) => e.date === day).map((e) => e.nutrients), supplementLogs.filter((l) => l.date === day)))
    .filter((_m, i) => totals[i].logged || supplementLogs.some((l) => l.date === days[i]));
  const daysOverLimit = microTargets ? microDays.filter((m) => upperLimitWarnings(m, microTargets).length > 0).length : 0;

  const weekWeights = weights.filter((w) => w.date >= first && w.date <= last);
  const before = weights.filter((w) => w.date < first).at(-1);
  const latest = weekWeights.at(-1);
  const change = latest && before ? latest.kg - before.kg : null;

  return (
    <div className="screen week wide">
      <header className="screen-header">
        <button type="button" className="icon-btn" aria-label="Previous week" onClick={() => setAnchor(addDays(first, -7))}>
          <ChevronLeft />
        </button>
        <div className="head-middle">
          <h1 className="h1">{days.includes(today) ? "This week" : "Week"}</h1>
          <p className="small muted">{formatWeekRange(first)}</p>
        </div>
        <button type="button" className="icon-btn" aria-label="Next week" onClick={() => setAnchor(addDays(first, 7))} disabled={last >= today}>
          <ChevronRight />
        </button>
      </header>

      <div className="week-column">
        <section className="card stack">
          <div>
            <h2 className="h3">Calories per day</h2>
            <p className="small muted">The higher the flower, the more calories. Petals grow with protein, leaves with fibre.</p>
          </div>
          <WeekField key={first} totals={totals} targets={targets} today={today} onOpenDay={onOpenDay} />
          <details>
            <summary className="small">Show as a table</summary>
            <table className="data">
              <thead>
                <tr>
                  <th>Day</th>
                  <th>kcal</th>
                  <th>Protein</th>
                  <th>Fibre</th>
                </tr>
              </thead>
              <tbody>
                {totals.map((t) => (
                  <tr key={t.day}>
                    <td>{formatDay(t.day)}</td>
                    <td>{t.logged ? fmtInt(t.n.kcal) : "-"}</td>
                    <td>{t.logged ? fmtG(t.n.protein) : "-"}</td>
                    <td>{t.logged ? fmtFiber(t.n) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>

        <div className="stats">
          <div className="stat">
            <div className="label">Average a day</div>
            <div className="value">{logged.length ? fmtInt(avg((n) => n.kcal)) : "-"}</div>
            <div className="sub">kcal, over {logged.length} logged day{logged.length === 1 ? "" : "s"}</div>
          </div>
          <div className="stat">
            <div className="label">Calories on target</div>
            <div className="value">
              {kcalDays} <span className="small muted">of {logged.length}</span>
            </div>
            <div className="sub">days within 10% of {fmtInt(targets.kcal)}</div>
          </div>
          <div className="stat">
            <div className="label">
              <i className="key protein" />
              Protein reached
            </div>
            <div className="value">
              {proteinDays} <span className="small muted">of {logged.length}</span>
            </div>
            <div className="sub">avg {logged.length ? fmtG(avg((n) => n.protein)) : "-"} of {fmtG(targets.protein)}</div>
          </div>
          <div className="stat">
            <div className="label">
              <i className="key fiber" />
              Fibre reached
            </div>
            <div className="value">
              {fiberDays} <span className="small muted">of {logged.length}</span>
            </div>
            <div className="sub">avg {logged.length ? fmtFiber({ fiber: avg((n) => n.fiber), fiberPartial: logged.some((t) => t.n.fiberPartial) }) : "-"} of {fmtG(targets.fiber)}</div>
          </div>
        </div>
      </div>

      <div className="week-column">
        <CheckinCard />

        <WeekMicros dayTotals={microDays} daysOverLimit={daysOverLimit} />

        <section className="card stack-sm">
          <div className="spread">
            <h2 className="h3">Weight</h2>
            <button type="button" className="btn btn-sm" onClick={() => setWeighing(true)}>
              <ScaleIcon size={18} /> Log weight
            </button>
          </div>
          {latest ? (
            <p>
              <b className="num" style={{ fontSize: 22 }}>{formatWeight(latest.kg, weightUnit)}</b>{" "}
              <span className="muted small">on {formatDay(latest.date)}</span>
              {change !== null && (
                <span className="small ink-2 line">
                  {change === 0 ? "Same as" : `${change < 0 ? "Down" : "Up"} ${formatWeightChange(Math.abs(change), weightUnit)} from`} {formatWeight(before!.kg, weightUnit)} on {formatDay(before!.date)}
                </span>
              )}
            </p>
          ) : (
            <p className="empty">No weight logged this week. Weigh in the morning, before breakfast, for numbers you can compare.</p>
          )}
          <WeightTrend key={first} weights={weights} endDay={last < today ? last : today} unit={weightUnit} />
        </section>
      </div>

      {weighing && <WeightSheet onClose={() => setWeighing(false)} />}
    </div>
  );
}
