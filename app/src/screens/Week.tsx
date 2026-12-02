/**
 * Week.tsx - Monday to Sunday at a glance: 7 small dials, calories per day as columns with your target line,
 * how often protein and fibre reached the target, vitamins and minerals (average a day), and your weight trend.
 *
 * Averages only count days where you logged something, so a forgotten day does not pull them down.
 * Note: every day is compared with your CURRENT targets (if you change your profile, old days move too).
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { entriesBetween, supplementLogsBetween, weightsBetween } from "../db";
import { addDays, formatDay, formatWeekRange, todayKey, weekDays, weekdayLetter } from "../lib/dates";
import { fmtFiber, fmtG, fmtInt } from "../lib/format";
import { dayMicros, upperLimitWarnings } from "../lib/micros";
import { formatWeight, formatWeightChange } from "../lib/units";
import { sumNutrients } from "../lib/nutrition";
import type { Targets } from "../lib/targets";
import type { LogEntry, NutrientTotals, SupplementLog, WeightEntry } from "../lib/types";
import { unitsOf, useAppData } from "../state/AppData";
import { ChevronLeft, ChevronRight, ScaleIcon } from "../components/Icons";
import { MiniDial } from "../components/Dial";
import { WeekMicros } from "./Micros";
import { WeightSheet } from "./WeightSheet";
import { WeightTrend } from "./WeightTrend";

/** The weight chart looks back 12 weeks before the shown week. */
const TREND_DAYS = 84;

const NO_ENTRIES: LogEntry[] = [];
const NO_WEIGHTS: WeightEntry[] = [];
const NO_SUPPLEMENT_LOGS: SupplementLog[] = [];

interface DayTotal {
  day: string;
  logged: boolean;
  n: NutrientTotals;
}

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
    <div className="screen">
      <header className="screen-header">
        <button type="button" className="icon-btn" aria-label="Previous week" onClick={() => setAnchor(addDays(first, -7))}>
          <ChevronLeft />
        </button>
        <div style={{ textAlign: "center" }}>
          <h1 className="h1">{days.includes(today) ? "This week" : "Week"}</h1>
          <p className="small muted">{formatWeekRange(first)}</p>
        </div>
        <button type="button" className="icon-btn" aria-label="Next week" onClick={() => setAnchor(addDays(first, 7))} disabled={last >= today}>
          <ChevronRight />
        </button>
      </header>

      <div className="week-strip">
        {totals.map((t) => (
          <button
            type="button"
            key={t.day}
            className="mini-day"
            aria-current={t.day === today ? "date" : undefined}
            aria-label={`${formatDay(t.day)}: ${t.logged ? `${fmtInt(t.n.kcal)} kcal` : "nothing logged"}. Open this day.`}
            onClick={() => onOpenDay(t.day)}
            disabled={t.day > today}
          >
            <span className="letter">{weekdayLetter(t.day)}</span>
            <MiniDial kcal={t.n.kcal} kcalTarget={targets.kcal} empty={!t.logged} />
            <span className="kcal">{t.logged ? fmtInt(t.n.kcal) : "-"}</span>
          </button>
        ))}
      </div>

      <section className="card stack">
        <div>
          <h2 className="h3">Calories per day</h2>
          <p className="small muted">The line is your target of {fmtInt(targets.kcal)} kcal. Tap a column for the numbers.</p>
        </div>
        <KcalColumns totals={totals} targets={targets} />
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
              <span className="small ink-2" style={{ display: "block" }}>
                {change === 0 ? "Same as" : `${change < 0 ? "Down" : "Up"} ${formatWeightChange(Math.abs(change), weightUnit)} from`} {formatWeight(before!.kg, weightUnit)} on {formatDay(before!.date)}
              </span>
            )}
          </p>
        ) : (
          <p className="empty">No weight logged this week. Weigh in the morning, before breakfast, for numbers you can compare.</p>
        )}
        <WeightTrend key={first} weights={weights} endDay={last < today ? last : today} unit={weightUnit} />
      </section>

      {weighing && <WeightSheet onClose={() => setWeighing(false)} />}
    </div>
  );
}

/**
 * The column chart: one column per day, your target as a line.
 * Columns more than 10% over the target turn orange AND get the word "over" above them
 * (colour is never the only signal). Tap or focus a column to see its numbers.
 */
function KcalColumns({ totals, targets }: { totals: DayTotal[]; targets: Targets }) {
  const [active, setActive] = useState<number | null>(null);
  const W = 340;
  const H = 190;
  const m = { top: 18, right: 8, bottom: 24, left: 40 };
  const plotW = W - m.left - m.right;
  const plotH = H - m.top - m.bottom;
  const maxValue = Math.max(targets.kcal * 1.25, ...totals.map((t) => t.n.kcal * 1.1));
  const step = maxValue > 4000 ? 1000 : 500;
  const yMax = Math.ceil(maxValue / step) * step;
  const y = (v: number) => m.top + plotH - (v / yMax) * plotH;
  const slot = plotW / 7;
  const barW = Math.min(24, slot * 0.55);
  const ticks = Array.from({ length: Math.floor(yMax / step) + 1 }, (_, i) => i * step).filter((_value, i, all) => all.length <= 6 || i % 2 === 0); // at most about 6 axis labels

  /** A column with a 4px rounded top and a square bottom on the baseline. */
  const barPath = (x: number, top: number, bottom: number) => {
    const r = Math.min(4, (bottom - top) / 2, barW / 2);
    return `M${x} ${bottom}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + barW - r}Q${x + barW} ${top} ${x + barW} ${top + r}V${bottom}Z`;
  };

  const tip = active !== null ? totals[active] : null;
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Calories per day this week, compared with your target">
        {ticks.map((v) => (
          <g key={v}>
            <line className="grid-line" x1={m.left} x2={W - m.right} y1={y(v)} y2={y(v)} />
            <text className="axis-label" x={m.left - 6} y={y(v) + 4} textAnchor="end">
              {fmtInt(v)}
            </text>
          </g>
        ))}
        {totals.map((t, i) => {
          const x = m.left + i * slot + (slot - barW) / 2;
          const over = t.n.kcal > targets.kcal * 1.1;
          const top = y(t.n.kcal);
          return (
            <g key={t.day}>
              <rect
                className="bar-hit"
                x={m.left + i * slot}
                y={m.top}
                width={slot}
                height={plotH}
                tabIndex={0}
                aria-label={`${formatDay(t.day)}: ${t.logged ? `${fmtInt(t.n.kcal)} kcal` : "nothing logged"}`}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(active === i ? null : i)}
              />
              {t.logged && t.n.kcal > 0 && <path className={`bar${over ? " over" : ""}`} d={barPath(x, top, y(0))} pointerEvents="none" />}
              {over && (
                <text className="axis-label" x={x + barW / 2} y={top - 5} textAnchor="middle" style={{ fill: "var(--ink-2)", fontWeight: 700 }}>
                  over
                </text>
              )}
              <text className="axis-label" x={m.left + i * slot + slot / 2} y={H - 6} textAnchor="middle">
                {weekdayLetter(t.day)}
              </text>
            </g>
          );
        })}
        <line className="target-line" x1={m.left} x2={W - m.right} y1={y(targets.kcal)} y2={y(targets.kcal)} />
        <line className="grid-line" x1={m.left} x2={W - m.right} y1={y(0)} y2={y(0)} style={{ stroke: "var(--line-strong)" }} />
      </svg>
      {tip && (
        <div className="tooltip" style={{ left: `${((m.left + (active! + 0.5) * slot) / W) * 100}%`, top: `${(Math.max(y(tip.n.kcal), m.top + 30) / H) * 100}%` }}>
          <b>{tip.logged ? `${fmtInt(tip.n.kcal)} kcal` : "Nothing logged"}</b>
          <div>{formatDay(tip.day)}</div>
          {tip.logged && (
            <div>
              {fmtG(tip.n.protein)} protein · {fmtFiber(tip.n)} fibre
            </div>
          )}
        </div>
      )}
    </div>
  );
}
