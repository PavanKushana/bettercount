/**
 * dates.test.ts - the day keys and the names of days.
 */
import { describe, expect, it } from "vitest";
import { addDays, addMonths, formatMonth, lastPlanDay, monthGrid, monthStart, weekDays, weekdayShort } from "./dates";

describe("weekdayShort", () => {
  it("writes short day names, so Saturday and Sunday can not be mixed up", () => {
    const week = weekDays("2026-12-03"); // Monday 30 Nov to Sunday 6 Dec
    expect(week.map(weekdayShort)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  });

  it("is the same day after a jump over a month end", () => {
    expect(weekdayShort(addDays("2026-11-28", 7))).toBe("Sat");
  });
});

describe("the month calendar", () => {
  it("starts every month on a Monday row and fills whole weeks", () => {
    const december = monthGrid("2026-12-17");
    expect(december.length % 7).toBe(0);
    expect(december[0]).toBeNull(); // 1 December 2026 is a Tuesday
    expect(december[1]).toBe("2026-12-01");
    expect(december.filter(Boolean)).toHaveLength(31);
    expect(monthGrid("2027-02-10").filter(Boolean)).toHaveLength(28);
  });

  it("moves by whole months without jumping over a short one", () => {
    expect(monthStart("2026-12-17")).toBe("2026-12-01");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-01");
    expect(addMonths("2026-12-05", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01-20", -1)).toBe("2025-12-01");
    expect(formatMonth("2026-12-17")).toBe("December 2026");
  });

  it("lets food be planned four weeks ahead", () => {
    expect(lastPlanDay("2026-12-03")).toBe("2026-12-31");
  });
});
