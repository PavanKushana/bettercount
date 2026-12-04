/**
 * mood.ts - how the figure feels about a day: the mood of its face, and the same in a few words for the screen.
 * Gentle on purpose. Low on something = hungry (looks at the food), never sad. Over the target = sleepy, never sick.
 * A face alone is not enough (small screens, people who do not see it well), so there are always words too.
 */
import { clamp } from "./maths";
import type { FaceMood } from "./world";

interface Day {
  kcal: number;
  protein: number;
  fiber: number;
}

export interface Feeling {
  mood: FaceMood;
  words: string | null; // null = nothing special to say
}

/**
 * The feeling of a day. `hour` = the time of day it is (or the sun is held at); null = a day that is over.
 *   over 100 % of the calories       -> sleepy ("over the target")
 *   90 to 100 %                      -> happy ("nicely full")
 *   protein or fibre far behind what the time of day would expect -> hungry ("a little low on protein")
 *   otherwise                        -> plain (a soft smile)
 * "Far behind": less than half of what is usual by now (by 20:00 the whole day; before 7:00 nothing yet).
 */
export function dayFeeling(eaten: Day, targets: Day, hour: number | null): Feeling {
  const share = targets.kcal > 0 ? eaten.kcal / targets.kcal : 0;
  const past = hour === null;
  if (share > 1) return { mood: "sleepy", words: past ? "Over the target that day." : "Over the target: a little sleepy." };
  if (share >= 0.9) return { mood: "happy", words: "Nicely full." };
  const expected = past ? 1 : clamp((hour - 7) / 13, 0, 1);
  const protein = targets.protein > 0 ? eaten.protein / targets.protein : 1;
  const fiber = targets.fiber > 0 ? eaten.fiber / targets.fiber : 1;
  if (expected >= 0.35 && Math.min(protein, fiber) < expected * 0.5) {
    return { mood: "hungry", words: `A little low on ${protein <= fiber ? "protein" : "fibre"}${past ? " that day" : ""}.` };
  }
  return { mood: "plain", words: null };
}
