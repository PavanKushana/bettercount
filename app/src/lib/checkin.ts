/**
 * checkin.ts - the weekly check-in: what does YOUR body really use?
 *
 * Every formula is an estimate. But if we know what you ate and how your weight moved, the rest is simple:
 *   real burn = what you ate a day - (how fast your weight changed) x 7,700 kcal per kg / 7 days
 * Example: you ate 2,000 kcal a day and lost 0.4 kg a week -> 2,000 + 0.4 x 7,700 / 7 = 2,440 kcal.
 * If you always forget the same bit (some oil), it is in both sides and the target still works.
 *
 * It only speaks up when there is enough to go on, and never jumps far in one go.
 * The number 7,700 kcal per kg is the same approximation the plan uses (see targets.ts).
 */
import { addDays } from "./dates";
import { RULES } from "./targets";
import { kgPerWeek, TREND } from "./trend";
import type { WeightEntry } from "./types";

export const CHECKIN = {
  days: TREND.speedDays, // looks at the last 28 days, today not included (today is not over)
  minLoggedDays: 14, // at least 14 of them with food
  minLoggedShare: 0.75, // and three quarters of the days between the first and the last one
  minDayKcal: 800, // a day under this was probably not logged completely
  maxOff: 0.25, // further than 25% from the formula: more likely a log with gaps than a special body
  minChange: 50, // smaller differences are noise
  round: 10,
} as const;

export interface DayIntake {
  date: string;
  kcal: number;
}

export type CheckinResult =
  | { kind: "waiting"; loggedDays: number; needDays: number; weighIns: number; needWeighIns: number } // not enough data yet
  | { kind: "gaps"; intake: number; perWeek: number; burn: number } // the result is not believable
  | { kind: "result"; intake: number; perWeek: number; burn: number; formula: number; change: number };

/** Works out your real burn from the food log and the weights. `formula` is what the app assumes without it. */
export function checkin(intakes: DayIntake[], weights: WeightEntry[], today: string, formula: number): CheckinResult {
  const first = addDays(today, -CHECKIN.days);
  const last = addDays(today, -1);
  const days = intakes.filter((d) => d.date >= first && d.date <= last && d.kcal >= CHECKIN.minDayKcal).sort((a, b) => a.date.localeCompare(b.date));
  const recent = weights.filter((w) => w.date > addDays(today, -CHECKIN.days) && w.date <= today);
  const perWeek = kgPerWeek(weights, today);
  const span = days.length ? Math.round((Date.parse(days[days.length - 1].date) - Date.parse(days[0].date)) / 86_400_000) + 1 : 0;
  if (days.length < CHECKIN.minLoggedDays || days.length < span * CHECKIN.minLoggedShare || perWeek === null) {
    return { kind: "waiting", loggedDays: days.length, needDays: CHECKIN.minLoggedDays, weighIns: recent.length, needWeighIns: TREND.speedMinPoints };
  }
  const intake = days.reduce((s, d) => s + d.kcal, 0) / days.length;
  const exact = intake - (perWeek * RULES.kcalPerKgBodyWeight) / 7;
  const burn = Math.round(exact / CHECKIN.round) * CHECKIN.round;
  if (Math.abs(exact - formula) > formula * CHECKIN.maxOff) return { kind: "gaps", intake, perWeek, burn };
  return { kind: "result", intake, perWeek, burn, formula, change: burn - Math.round(formula / CHECKIN.round) * CHECKIN.round };
}

/** Is the difference big enough to offer a new target? */
export function worthChanging(r: CheckinResult): boolean {
  return r.kind === "result" && Math.abs(r.change) >= CHECKIN.minChange;
}
