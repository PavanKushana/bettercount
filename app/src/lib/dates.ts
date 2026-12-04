/**
 * dates.ts - days as simple text keys like "2026-11-25", in LOCAL time.
 *
 * Why not `new Date().toISOString()`? That gives UTC time. In Germany (UTC+1) a snack at 00:30
 * would be saved on the day before. So every day key here is built from the local date parts.
 * Weeks start on Monday (German calendar).
 */

/** Adds a leading zero: 5 -> "05". */
function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Local day key for a Date, e.g. "2026-11-25". */
export function toDayKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Today's day key. */
export function todayKey(now: Date = new Date()): string {
  return toDayKey(now);
}

/** Turns a day key back into a Date at local noon (noon avoids daylight-saving edge cases). */
export function fromDayKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/** The day key `days` days later (or earlier when negative). */
export function addDays(key: string, days: number): string {
  const d = fromDayKey(key);
  d.setDate(d.getDate() + days);
  return toDayKey(d);
}

/** How far ahead food can be planned: four weeks. */
export const PLAN_DAYS = 28;

/** The last day that can be planned, seen from today. */
export function lastPlanDay(today: string = todayKey()): string {
  return addDays(today, PLAN_DAYS);
}

/** The first day of the month that contains this day: "2026-12-01". */
export function monthStart(key: string): string {
  return `${key.slice(0, 7)}-01`;
}

/** The same day of another month, moved by `months`: always the 1st, so "31 Jan + 1" can not jump over February. */
export function addMonths(monthKey: string, months: number): string {
  const d = fromDayKey(monthStart(monthKey));
  d.setMonth(d.getMonth() + months);
  return toDayKey(d);
}

/** The days of a month in a calendar grid of whole weeks (Monday first). Days of the months around are null. */
export function monthGrid(monthKey: string): (string | null)[] {
  const first = monthStart(monthKey);
  const next = addMonths(first, 1);
  const lead = (fromDayKey(first).getDay() + 6) % 7; // Mondays before the 1st
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let day = first; day < next; day = addDays(day, 1)) cells.push(day);
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** "December 2026" */
export function formatMonth(monthKey: string): string {
  return fromDayKey(monthStart(monthKey)).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

/** The Monday of the week that contains this day. */
export function weekStart(key: string): string {
  const d = fromDayKey(key);
  const daysSinceMonday = (d.getDay() + 6) % 7; // getDay(): Sunday = 0, Monday = 1 ...
  return addDays(key, -daysSinceMonday);
}

/** The 7 day keys of the week (Monday first) that contains this day. */
export function weekDays(key: string): string[] {
  const monday = weekStart(key);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** "Wed 25 Nov" */
export function formatDay(key: string): string {
  return fromDayKey(key).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/**
 * "Mon", "Tue", "Wed" ... for the week. Not single letters: "S" could be Saturday or Sunday.
 * The browser writes the name, so a German version only has to pass "de-DE" here ("Mo.", "Di.", "Mi.").
 */
export function weekdayShort(key: string): string {
  return fromDayKey(key).toLocaleDateString("en-GB", { weekday: "short" });
}

/** "23 - 29 Nov" or "30 Nov - 6 Dec" for a week header. */
export function formatWeekRange(mondayKey: string): string {
  const start = fromDayKey(mondayKey);
  const end = fromDayKey(addDays(mondayKey, 6));
  const sameMonth = start.getMonth() === end.getMonth();
  const startText = sameMonth
    ? String(start.getDate())
    : start.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const endText = end.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${startText} - ${endText}`;
}

/**
 * Which meal fits the current time: after midnight until 4 a late snack, then breakfast until 11,
 * lunch until 16, snack until 19, then dinner.
 */
export function mealForTime(now: Date = new Date()): "breakfast" | "lunch" | "snack" | "dinner" {
  const h = now.getHours();
  if (h < 4) return "snack";
  if (h < 11) return "breakfast";
  if (h < 16) return "lunch";
  if (h < 19) return "snack";
  return "dinner";
}
