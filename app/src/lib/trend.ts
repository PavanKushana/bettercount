/**
 * trend.ts - what your weigh-ins say over weeks, not days.
 *
 * One weigh-in jumps by 1 to 2 kg from day to day (water, salt, food), so the chart shows two things:
 *  - every weigh-in as a dot
 *  - the 7-day average as a line (the mean of the weigh-ins in the 7 days up to that day)
 * The speed (kg per week) is the slope of the straight line that fits the last 4 weeks best ("least squares").
 */
import { addDays, fromDayKey } from "./dates";
import type { WeightEntry } from "./types";

export const TREND = {
  averageDays: 7,
  speedDays: 28, // the speed looks at the last 4 weeks
  speedMinPoints: 4, // and needs at least 4 weigh-ins ...
  speedMinSpan: 10, // ... over at least 10 days, otherwise it would be a guess
} as const;

export interface TrendPoint {
  date: string;
  kg: number; // the weigh-in
  average: number; // the 7-day average up to this day
}

/** Days between two day keys (later minus earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((fromDayKey(to).getTime() - fromDayKey(from).getTime()) / 86_400_000);
}

/** Every weigh-in with its 7-day average. Expects any order, returns oldest first. */
export function trendPoints(weights: WeightEntry[]): TrendPoint[] {
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((w) => {
    const start = addDays(w.date, -(TREND.averageDays - 1));
    const near = sorted.filter((x) => x.date >= start && x.date <= w.date);
    return { date: w.date, kg: w.kg, average: near.reduce((s, x) => s + x.kg, 0) / near.length };
  });
}

/** Kilograms per week over the last 4 weeks (minus = going down), or null when there is too little data. */
export function kgPerWeek(weights: WeightEntry[], today: string): number | null {
  const start = addDays(today, -(TREND.speedDays - 1));
  const recent = weights.filter((w) => w.date >= start && w.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  if (recent.length < TREND.speedMinPoints) return null;
  if (daysBetween(recent[0].date, recent[recent.length - 1].date) < TREND.speedMinSpan) return null;
  const xs = recent.map((w) => daysBetween(recent[0].date, w.date));
  const meanX = xs.reduce((s, x) => s + x, 0) / xs.length;
  const meanY = recent.reduce((s, w) => s + w.kg, 0) / recent.length;
  const top = recent.reduce((s, w, i) => s + (xs[i] - meanX) * (w.kg - meanY), 0);
  const bottom = xs.reduce((s, x) => s + (x - meanX) ** 2, 0);
  return bottom === 0 ? null : (top / bottom) * 7;
}

/** Clean axis numbers around the data: whole steps of 0.5, 1, 2, 5 or 10, at least 2 steps high. */
export function niceRange(min: number, max: number): { min: number; max: number; step: number } {
  const span = Math.max(max - min, 1);
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((s) => span / s <= 4) ?? 100;
  const lo = Math.floor((min - step * 0.2) / step) * step;
  const hi = Math.ceil((max + step * 0.2) / step) * step;
  return { min: lo, max: Math.max(hi, lo + step * 2), step };
}
