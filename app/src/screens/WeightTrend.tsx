/**
 * WeightTrend.tsx - the weight chart on the Week screen: every weigh-in as a dot, the 7-day average as a line,
 * and how fast it is going (kg per week over the last 4 weeks).
 * Move over the chart (or use the arrow keys) for the numbers of one day; the same numbers are in the table.
 */
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatDay } from "../lib/dates";
import { RULES } from "../lib/targets";
import { daysBetween, kgPerWeek, niceRange, TREND, trendPoints } from "../lib/trend";
import type { WeightEntry } from "../lib/types";
import { formatRate, formatWeight, kgToLb, type WeightUnit } from "../lib/units";

const W = 340;
const H = 190;
const M = { top: 14, right: 16, bottom: 24, left: 40 };

/** "Going down about 0.4 kg a week", in words. */
function speedText(speed: number, unit: WeightUnit): string {
  if (Math.abs(speed) < 0.05) return "Steady over the last 4 weeks.";
  const rounded = Math.round(Math.abs(speed) * 10) / 10;
  return `Going ${speed < 0 ? "down" : "up"} about ${formatRate(Math.max(rounded, 0.1), unit)} (last 4 weeks).`;
}

export function WeightTrend({ weights, endDay, unit }: { weights: WeightEntry[]; endDay: string; unit: WeightUnit }) {
  const [active, setActive] = useState<number | null>(null);
  const points = trendPoints(weights.filter((w) => w.date <= endDay));
  if (points.length < 2) {
    return points.length === 1 ? <p className="small muted">Log one more day and your trend chart starts here.</p> : null;
  }

  // Stone users read the axis in pounds: "12 st 4 lb" is too long for it
  const toAxis = (kg: number) => (unit === "kg" ? kg : kgToLb(kg));
  const values = points.flatMap((p) => [toAxis(p.kg), toAxis(p.average)]);
  const range = niceRange(Math.min(...values), Math.max(...values));
  const span = Math.max(daysBetween(points[0].date, points[points.length - 1].date), 1);
  const x = (date: string) => M.left + (daysBetween(points[0].date, date) / span) * (W - M.left - M.right);
  const y = (kg: number) => M.top + (1 - (toAxis(kg) - range.min) / (range.max - range.min)) * (H - M.top - M.bottom);
  const ticks = Array.from({ length: Math.round((range.max - range.min) / range.step) + 1 }, (_, i) => range.min + i * range.step);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)} ${y(p.average).toFixed(1)}`).join("");

  const speed = kgPerWeek(weights, endDay);
  const last = points[points.length - 1];
  const tooFast = speed !== null && -speed > last.average * RULES.maxLossShareOfWeightPerWeek;
  const tip = active !== null ? points[active] : null;

  /** The weigh-in closest to the pointer. */
  function follow(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i;
    });
    setActive(best);
  }

  /** Left and right arrows walk from day to day. */
  function onKey(e: KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const step = e.key === "ArrowLeft" ? -1 : 1;
    setActive((a) => Math.min(Math.max((a ?? points.length) + step, 0), points.length - 1));
  }

  return (
    <div className="stack-sm">
      <p className="ink-2 small">
        {speed === null
          ? `Weigh in at least ${TREND.speedMinPoints} times over ${TREND.speedMinSpan} days to see your speed.`
          : speedText(speed, unit)}
      </p>
      {tooFast && (
        <p className="note warn small" role="status">
          This is faster than 1% of your weight a week, the limit this app uses. Eating a bit more is the safer way. If it
          is not on purpose, talk to a doctor.
        </p>
      )}
      <div className="chart-legend small ink-2" aria-hidden="true">
        <span>
          <i className="legend-dot" /> Weigh-in
        </span>
        <span>
          <i className="legend-line" /> 7-day average
        </span>
      </div>
      <div className="chart">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          tabIndex={0}
          aria-label={`Weight from ${formatDay(points[0].date)} to ${formatDay(last.date)}. 7-day average now ${formatWeight(last.average, unit)}. The numbers are in the table below.`}
          onPointerMove={follow}
          onPointerDown={follow}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((a) => a ?? points.length - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={onKey}
        >
          {ticks.map((t) => {
            const ty = M.top + (1 - (t - range.min) / (range.max - range.min)) * (H - M.top - M.bottom);
            return (
              <g key={t}>
                <line className="grid-line" x1={M.left} x2={W - M.right} y1={ty} y2={ty} />
                <text className="axis-label" x={M.left - 6} y={ty + 4} textAnchor="end">
                  {range.step < 1 ? t.toFixed(1) : t}
                </text>
              </g>
            );
          })}
          <text className="axis-label" x={M.left} y={H - 6}>
            {formatDay(points[0].date)}
          </text>
          <text className="axis-label" x={W - M.right} y={H - 6} textAnchor="end">
            {formatDay(last.date)}
          </text>
          {tip && <line className="crosshair" x1={x(tip.date)} x2={x(tip.date)} y1={M.top} y2={H - M.bottom} />}
          {points.map((p) => (
            <circle key={p.date} className="trend-dot" cx={x(p.date)} cy={y(p.kg)} r={4} />
          ))}
          <path className="trend-line" d={line} pathLength={1} />
          <circle className="trend-end" cx={x((tip ?? last).date)} cy={y((tip ?? last).average)} r={5} />
        </svg>
        {tip && (
          <div
            className="tooltip"
            style={{
              left: `${Math.min(Math.max((x(tip.date) / W) * 100, 24), 76)}%`,
              top: `${(Math.max(Math.min(y(tip.kg), y(tip.average)), 52) / H) * 100}%`,
            }}
          >
            <b>{formatWeight(tip.kg, unit)}</b>
            <div>{formatDay(tip.date)}</div>
            <div>7-day average {formatWeight(tip.average, unit)}</div>
          </div>
        )}
      </div>
      <details>
        <summary className="small">Show weights as a table</summary>
        <table className="data">
          <thead>
            <tr>
              <th>Day</th>
              <th>Weight</th>
              <th>7-day average</th>
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((p) => (
              <tr key={p.date}>
                <td>{formatDay(p.date)}</td>
                <td>{formatWeight(p.kg, unit)}</td>
                <td>{formatWeight(p.average, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
