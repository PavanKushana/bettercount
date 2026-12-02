/**
 * light.ts - the light of the day: which colour the ground has at an hour, where the sun stands, and at which hour a
 * meal belongs. Pure functions, see figure.test.ts.
 */
import type { Meal } from "../lib/types";
import { clamp, lerp, smooth } from "./maths";

/** The sun moves from 6:00 (left) to 22:00 (right). */
export const DAY_FROM = 6;
export const DAY_TO = 22;

/** The ground in the dark mode. The same as --page in tokens.css. */
export const NIGHT = "#0d231c";

/** [hour, colour]: night, dawn, morning, midday, afternoon, evening, late. In between the colours flow into each other. */
const LIGHT: readonly (readonly [number, string])[] = [
  [0, "#d2c8f9"], [4, "#d2c8f9"], [5.5, "#ffc9b0"], [7, "#ffd6a6"], [9, "#ffe699"], [11, "#e4efbf"], [13, "#b5e7f5"],
  [15.5, "#b9dff5"], [17.5, "#ffd8ae"], [19, "#ffc2b3"], [20.5, "#f8b9d0"], [22, "#d2c8f9"],
];

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c: number[]): string => `#${c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("")}`;

/** A colour between two colours. */
export function mixHex(a: string, b: string, t: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return hex(x.map((v, i) => lerp(v, y[i], t)));
}

/** The colour of the ground at an hour of the day. */
export function groundAt(hour: number): string {
  for (let i = 1; i < LIGHT.length; i++) {
    const [a, b] = [LIGHT[i - 1], LIGHT[i]];
    if (hour <= b[0]) return mixHex(a[1], b[1], smooth((hour - a[0]) / (b[0] - a[0])));
  }
  return LIGHT[LIGHT.length - 1][1];
}

/** The part of the day that is over: 0 at 6:00, 1 at 22:00. */
export const dayPart = (hour: number): number => clamp((hour - DAY_FROM) / (DAY_TO - DAY_FROM), 0, 1);

/** The hour right now as a number (14:30 = 14.5). */
export const hourOf = (time: Date): number => time.getHours() + time.getMinutes() / 60;

/** "14:30" */
export function clockText(hour: number): string {
  const minutes = Math.round(hour * 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Where a meal hangs on the path of the sun. */
export const MEAL_HOUR: Record<Meal, number> = { breakfast: 8, lunch: 12.75, snack: 16, dinner: 19.5 };

/** Where the sun rests when nobody holds it: now for today, the evening for a day that is over. */
export function homeHour(isToday: boolean, clock: number): number {
  return isToday ? clamp(clock, DAY_FROM, DAY_TO) : 21.5;
}

/** When a meal counts as eaten while the sun is moved. Never later than the sun's resting place: what is logged is eaten. */
export const eatenHour = (meal: Meal, home: number): number => Math.min(MEAL_HOUR[meal], home);
