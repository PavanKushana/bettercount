/**
 * Week.tsx - Monday to Sunday at a glance: seven figures on a carousel, the towers of calories against your target,
 * how often protein and fibre reached the target, vitamins and minerals (average a day), and your weight trend.
 *
 * Averages only count days where you logged something, so a forgotten day does not pull them down.
 * Note: every day is compared with your CURRENT targets (if you change your profile, old days move too).
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import { entriesBetween, supplementLogsBetween, weightsBetween } from "../db";
import { addDays, formatDay, formatWeekRange, todayKey, weekdayShort, weekDays } from "../lib/dates";
import { fmtFiber, fmtG, fmtInt } from "../lib/format";
import { dayMicros, upperLimitWarnings } from "../lib/micros";
import { formatWeight, formatWeightChange } from "../lib/units";
import { sumNutrients } from "../lib/nutrition";
import type { LogEntry, NutrientTotals, SupplementLog, WeightEntry } from "../lib/types";
import { unitsOf, useAppData } from "../state/AppData";
import { CutNumber } from "../components/CutText";
import { ChevronLeft, ChevronRight, ScaleIcon } from "../components/Icons";
import { kindsOfDay } from "../figure/mix";
import { dayFeeling } from "../figure/mood";
import { StageOverlay, useFrame, useScene, useStage } from "../figure/Stage";
import { CheckinCard } from "./CheckinCard";
import { WeekMicros } from "./Micros";
import { WeekTowers, type DayTotal } from "./WeekTowers";
import { WeightSheet } from "./WeightSheet";
import { WeightTrend } from "./WeightTrend";

/** The weight chart looks back 12 weeks before the shown week. */
const TREND_DAYS = 84;

const NO_ENTRIES: LogEntry[] = [];
const NO_WEIGHTS: WeightEntry[] = [];
const NO_SUPPLEMENT_LOGS: SupplementLog[] = [];

export function Week({ onOpenDay }: { onOpenDay: (day: string) => void }) {
  const { targets, microTargets, profile } = useAppData();
  const { clock } = useStage();
  const { weightUnit } = unitsOf(profile);
  const [anchor, setAnchor] = useState(todayKey());
  const [weighing, setWeighing] = useState(false);
  const days = useMemo(() => weekDays(anchor), [anchor]);
  const first = days[0];
  const last = days[6];
  const today = todayKey();
  const start = days.includes(today) ? days.indexOf(today) : 6;
  const [picked, setPicked] = useState(start);
  const entries = useLiveQuery(() => entriesBetween(first, last), [first], NO_ENTRIES);
  const weights = useLiveQuery(() => weightsBetween(addDays(first, -TREND_DAYS), last), [first], NO_WEIGHTS);
  const supplementLogs = useLiveQuery(() => supplementLogsBetween(first, last), [first], NO_SUPPLEMENT_LOGS);

  const totals: DayTotal[] = useMemo(
    () =>
      days.map((day) => {
        const list = entries.filter((e) => e.date === day);
        return { day, logged: list.length > 0, n: sumNutrients(list.map((e) => e.nutrients)) };
      }),
    [days, entries],
  );
  const kinds = useMemo(() => days.map((day) => kindsOfDay(entries.filter((e) => e.date === day), targets?.kcal ?? 1)), [days, entries, targets?.kcal]);
  const logged = totals.filter((t) => t.logged);

  const world = useScene("week", {
    label: `Seven figures on a carousel, one for each day. ${logged.length} of 7 days have food. The numbers are below.`,
    handlers: {
      day: setPicked,
      open: (i) => days[i] <= today && onOpenDay(days[i]),
    },
  });
  useEffect(() => {
    if (!world || !targets) return;
    world.setWeek(
      totals.map((t, i) => ({
        kinds: kinds[i],
        left: t.n.fiber / Math.max(targets.fiber, 1),
        right: t.n.protein / Math.max(targets.protein, 1),
        // each day has the face of how it went (today: so far); days without food just smile
        face: t.logged && t.day <= today ? dayFeeling(t.n, targets, t.day === today ? clock : null).mood : "plain",
      })),
    );
  }, [world, totals, kinds, targets, today, clock]);
  useEffect(() => {
    setPicked(start);
    world?.faceDay(start);
  }, [world, first, start]);

  if (!targets) return null;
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
  const chosen = totals[picked];

  /** Chooses a day on the towers: the carousel turns it to the front. */
  function pick(index: number) {
    setPicked(index);
    world?.turnTo(index);
  }

  return (
    <div className="screen week">
      <StageOverlay>
        <button type="button" className="icon-btn stage-btn left" aria-label="Previous week" onClick={() => setAnchor(addDays(first, -7))}>
          <ChevronLeft />
        </button>
        <button type="button" className="icon-btn stage-btn right" aria-label="Next week" onClick={() => setAnchor(addDays(first, 7))} disabled={last >= today}>
          <ChevronRight />
        </button>
        <WeekLetters days={days} picked={picked} />
      </StageOverlay>

      <header className="week-head">
        <div className="day-title">
          <h1 className="h2">{days.includes(today) ? "This week" : "Week"}</h1>
          <span className="small muted">{formatWeekRange(first)}</span>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => world?.wave()}>
          Wave
        </button>
      </header>

      <section className="day-pick" aria-live="polite">
        <div>
          <p className="small">{chosen.day === today ? `${formatDay(chosen.day)}, today so far` : formatDay(chosen.day)}</p>
          <CutNumber className="day-number" value={chosen.n.kcal} format={fmtInt} />
          <p className="day-word">kcal</p>
        </div>
        <div className="day-left">
          <b className="num">{Math.round((chosen.n.kcal / Math.max(targets.kcal, 1)) * 100)}%</b>
          <span>of the target</span>
          {chosen.day <= today && (
            <button type="button" className="link-btn" onClick={() => onOpenDay(chosen.day)}>
              Open this day
            </button>
          )}
        </div>
      </section>
      <div className="stats">
        <PickedGoal kind="protein" label="Protein" value={chosen.n.protein} target={targets.protein} />
        <PickedGoal kind="fiber" label="Fibre" value={chosen.n.fiber} target={targets.fiber} />
      </div>

      <section className="card stack">
        <div>
          <h2 className="h3">Calories per day</h2>
          <p className="small muted">Spin the stage or tap a tower. The arms on the stage show protein (right) and fibre (left).</p>
        </div>
        <WeekTowers totals={totals} kinds={kinds} targetKcal={targets.kcal} picked={picked} today={today} onPick={pick} onOpen={onOpenDay} />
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

      {weighing && <WeightSheet onClose={() => setWeighing(false)} />}
    </div>
  );
}

/** The weekday ("Mon") at the feet of every figure. Only for the eyes: the towers below say the same. */
function WeekLetters({ days, picked }: { days: string[]; picked: number }) {
  const { world } = useStage();
  const letters = useRef<(HTMLSpanElement | null)[]>([]);
  useFrame(() => {
    if (!world) return;
    letters.current.forEach((el, i) => {
      if (!el) return;
      const { x, y, near } = world.weekSpot(i);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${(0.86 + near * 0.14).toFixed(2)})`;
      el.style.opacity = String(Math.min(1, Math.max(0.25, 0.65 + near * 0.6)));
    });
  });
  return (
    <div className="week-letters" aria-hidden="true">
      {days.map((day, i) => (
        <span
          key={day}
          className={i === picked ? "on" : undefined}
          ref={(el) => {
            letters.current[i] = el;
          }}
        >
          {weekdayShort(day)}
        </span>
      ))}
    </div>
  );
}

/** Protein or fibre of the chosen day. */
function PickedGoal({ kind, label, value, target }: { kind: "protein" | "fiber"; label: string; value: number; target: number }) {
  return (
    <div className="stat">
      <div className="label">
        <i className={`key ${kind}`} />
        {label}
      </div>
      <div className="value">{fmtG(value)}</div>
      <div className="sub">
        of {fmtG(target)}
        {value >= target && ", reached"}
      </div>
    </div>
  );
}
