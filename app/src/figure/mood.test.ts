/**
 * mood.test.ts - the face of the figure follows the day, gently, and always says it in words too.
 */
import { describe, expect, it } from "vitest";
import { dayFeeling } from "./mood";

const targets = { kcal: 2000, protein: 100, fiber: 30 };

describe("the feeling of a day", () => {
  it("is plain in the morning before anything is eaten", () => {
    expect(dayFeeling({ kcal: 0, protein: 0, fiber: 0 }, targets, 8)).toEqual({ mood: "plain", words: null });
  });

  it("is hungry, not sad, when protein or fibre is far behind for the time of day, and says which", () => {
    expect(dayFeeling({ kcal: 900, protein: 10, fiber: 20 }, targets, 15)).toEqual({ mood: "hungry", words: "A little low on protein." });
    expect(dayFeeling({ kcal: 900, protein: 70, fiber: 2 }, targets, 15).words).toBe("A little low on fibre.");
    expect(dayFeeling({ kcal: 900, protein: 40, fiber: 12 }, targets, 13).mood).toBe("plain"); // about on the way
  });

  it("is happy near the target and sleepy over it", () => {
    expect(dayFeeling({ kcal: 1850, protein: 90, fiber: 25 }, targets, 20)).toEqual({ mood: "happy", words: "Nicely full." });
    expect(dayFeeling({ kcal: 2300, protein: 90, fiber: 25 }, targets, 21).mood).toBe("sleepy");
  });

  it("looks back on a day that is over", () => {
    expect(dayFeeling({ kcal: 1200, protein: 30, fiber: 25 }, targets, null)).toEqual({ mood: "hungry", words: "A little low on protein that day." });
    expect(dayFeeling({ kcal: 2500, protein: 120, fiber: 30 }, targets, null).words).toBe("Over the target that day.");
  });
});
