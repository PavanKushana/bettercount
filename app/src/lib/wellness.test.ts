/**
 * wellness.test.ts - checks the drinks, waist and weight-trend maths.
 * Run with: npm test
 */
import { describe, expect, it } from "vitest";
import { kgPerWeek, niceRange, trendPoints } from "./trend";
import { fmtRatio, waistGroup, waistRatio } from "./waist";
import { addWater, fmtWater, glassLevel, WATER } from "./water";

/** A weigh-in. */
const w = (date: string, kg: number) => ({ date, kg, updatedAt: 1 });

describe("water", () => {
  it("never goes under 0 or over the guard", () => {
    expect(addWater(0, -250)).toBe(0);
    expect(addWater(500, 250)).toBe(750);
    expect(addWater(WATER.maxMl, 250)).toBe(WATER.maxMl);
  });

  it("the glass is full at the guide amount and stays full", () => {
    expect(glassLevel(750)).toBe(0.5);
    expect(glassLevel(1500)).toBe(1);
    expect(glassLevel(3000)).toBe(1);
  });

  it("writes ml and litres", () => {
    expect(fmtWater(750)).toBe("750 ml");
    expect(fmtWater(1250)).toBe("1.25 L");
    expect(fmtWater(1500)).toBe("1.5 L");
  });
});

describe("waist", () => {
  it("puts the NICE edges in the right group", () => {
    expect(waistGroup(0.39)).toBe("unlisted");
    expect(waistGroup(0.4)).toBe("healthy");
    expect(waistGroup(0.4999)).toBe("healthy");
    expect(waistGroup(0.5)).toBe("increased");
    expect(waistGroup(0.5999)).toBe("increased");
    expect(waistGroup(0.6)).toBe("high");
  });

  it("exactly half the height is not healthy any more", () => {
    expect(waistGroup(waistRatio(87.5, 175))).toBe("increased");
  });

  it("the number shown always fits its group", () => {
    expect(fmtRatio(0.4971)).toBe("0.49");
    expect(fmtRatio(0.5)).toBe("0.50");
    expect(fmtRatio(0.58)).toBe("0.58"); // 0.58 * 100 is 57.99... in computer maths
  });
});

describe("weight trend", () => {
  it("averages only the weigh-ins of the last 7 days", () => {
    const p = trendPoints([w("2026-11-10", 80), w("2026-11-01", 90), w("2026-11-08", 82)]);
    expect(p.map((x) => x.date)).toEqual(["2026-11-01", "2026-11-08", "2026-11-10"]);
    expect(p[1].average).toBe(82); // 1 Nov is 7 days earlier: outside
    expect(p[2].average).toBe(81);
  });

  it("finds a steady 0.5 kg a week down", () => {
    const list = [w("2026-11-01", 80), w("2026-11-08", 79.5), w("2026-11-15", 79), w("2026-11-22", 78.5)];
    expect(kgPerWeek(list, "2026-11-22")).toBeCloseTo(-0.5, 6);
  });

  it("gives no speed when there is too little data", () => {
    expect(kgPerWeek([], "2026-11-22")).toBeNull();
    const three = [w("2026-11-02", 80), w("2026-11-12", 79), w("2026-11-22", 78)];
    expect(kgPerWeek(three, "2026-11-22")).toBeNull();
    const close = [w("2026-11-19", 80), w("2026-11-20", 80), w("2026-11-21", 80), w("2026-11-22", 80)];
    expect(kgPerWeek(close, "2026-11-22")).toBeNull();
  });

  it("ignores weigh-ins older than 4 weeks", () => {
    const list = [w("2026-09-01", 120), w("2026-11-01", 80), w("2026-11-08", 80), w("2026-11-15", 80), w("2026-11-22", 80)];
    expect(kgPerWeek(list, "2026-11-22")).toBeCloseTo(0, 6);
  });

  it("the axis covers the data with clean steps", () => {
    const ranges: [number, number][] = [[77.6, 77.6], [76, 79.4], [70, 95]];
    for (const [a, b] of ranges) {
      const r = niceRange(a, b);
      expect(r.min).toBeLessThanOrEqual(a);
      expect(r.max).toBeGreaterThanOrEqual(b);
      expect((r.max - r.min) / r.step).toBeLessThanOrEqual(7);
    }
  });
});
