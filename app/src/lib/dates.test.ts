/**
 * dates.test.ts - the day keys and the names of days.
 */
import { describe, expect, it } from "vitest";
import { addDays, weekDays, weekdayShort } from "./dates";

describe("weekdayShort", () => {
  it("writes short day names, so Saturday and Sunday can not be mixed up", () => {
    const week = weekDays("2026-12-03"); // Monday 30 Nov to Sunday 6 Dec
    expect(week.map(weekdayShort)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  });

  it("is the same day after a jump over a month end", () => {
    expect(weekdayShort(addDays("2026-11-28", 7))).toBe("Sat");
  });
});
