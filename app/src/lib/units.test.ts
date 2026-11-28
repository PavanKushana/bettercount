/**
 * units.test.ts - checks the metric / imperial conversions.
 * Run with: npm test
 */
import { describe, expect, it } from "vitest";
import { cmToFtIn, formatHeight, formatRate, formatWeight, ftInToCm, kgToLb, kgToStLb, lbToKg, stLbToKg } from "./units";

describe("units", () => {
  it("height: 175 cm is 5 ft 9 in (68.9 inches, rounded to 69)", () => {
    expect(cmToFtIn(175)).toEqual({ feet: 5, inches: 9 });
    expect(ftInToCm(5, 9)).toBeCloseTo(175.26, 2);
    expect(formatHeight(175, "ftin")).toBe("5 ft 9 in");
    expect(formatHeight(175.3, "cm")).toBe("175 cm");
  });

  it("inches never show as 12: 182.6 cm rounds up to 6 ft 0 in", () => {
    expect(cmToFtIn(182.6)).toEqual({ feet: 6, inches: 0 });
  });

  it("weight: 1 lb is exactly 0.45359237 kg", () => {
    expect(lbToKg(1)).toBeCloseTo(0.45359237, 8);
    expect(kgToLb(78)).toBeCloseTo(171.96, 2);
    expect(formatWeight(78, "lb")).toBe("172.0 lb");
  });

  it("stone: 78 kg is 172 lb = 12 st 4 lb", () => {
    expect(kgToStLb(78)).toEqual({ stone: 12, pounds: 4 });
    expect(stLbToKg(12, 4)).toBeCloseTo(78.02, 2);
    expect(formatWeight(78, "stlb")).toBe("12 st 4 lb");
  });

  it("speeds keep small numbers readable", () => {
    expect(formatRate(0.25, "kg")).toBe("0.25 kg a week");
    expect(formatRate(0.5, "lb")).toBe("1.1 lb a week");
  });
});
