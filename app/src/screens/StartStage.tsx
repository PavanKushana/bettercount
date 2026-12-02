/**
 * StartStage.tsx - what the figure does on the stage during the first start:
 *  - useWelcome: piles of slices become a body, a ring measures it, then the colours of a day fly in
 *  - useYears: one slice for every year of your age
 *  - useCheckScene: what a result is about (a scan, the waist, sleeping, moving)
 *  - usePlanScene: the plan as coloured slices
 *  - StartTop: the back arrow, and a sun that rises with every answer
 */
import { useEffect, useRef, useState } from "react";
import type { CheckId } from "../lib/body";
import { motionAllowed } from "../lib/motion";
import type { Targets } from "../lib/targets";
import { ChevronLeft } from "../components/Icons";
import { clamp, type Vec3 } from "../figure/maths";
import { energyMix, KINDS, splitSlices } from "../figure/mix";
import { SLICES } from "../figure/skeleton";
import type { SliceItem } from "../figure/slices";
import { StageOverlay, useFrame, useStage } from "../figure/Stage";
import type { World } from "../figure/world";

// ---------- welcome ----------

/** A colourful day: [kind, how many slices]. It adds up to 100. */
const SAMPLE: readonly (readonly [number, number])[] = [
  [2, 7], [1, 1], [0, 2], [3, 2], [2, 3], [0, 1], [2, 5], [1, 1], [0, 1], [3, 2], [2, 5], [0, 3], [1, 1], [2, 9], [0, 2], [3, 3],
  [3, 6], [0, 1], [1, 1], [2, 4], [0, 5], [3, 7], [2, 7], [0, 1], [1, 1], [2, 3], [0, 6], [3, 3], [2, 4], [1, 1], [3, 2],
];
const sampleSlices: SliceItem[] = SAMPLE.flatMap(([kind, n], part) => Array.from({ length: n }, (_, i) => ({ key: `hello-${part}-${i}`, kind, food: "" })));

/** Somewhere around the body. */
function around(): Vec3 {
  const a = Math.random() * Math.PI * 2;
  return [Math.cos(a) * 0.5, 0.1 + Math.random(), Math.sin(a) * 0.5];
}

/** Plays the welcome. Returns how many parts of the promise are said (0, 1 or 2). */
export function useWelcome(world: World | null, active: boolean): number {
  const [said, setSaid] = useState(0);
  const play = useRef({ t: -1, step: 0 });

  useEffect(() => {
    if (!world || !active) return;
    const { fig, slices } = world;
    fig.left.goal = fig.right.goal = 0;
    if (!motionAllowed()) {
      fig.pile = 0;
      fig.left.goal = fig.right.goal = 0.9;
      slices.set(sampleSlices, { still: true });
      setSaid(2);
      return () => {
        fig.left.goal = fig.right.goal = 0.08;
        slices.set([], { still: true });
      };
    }
    slices.set([], { still: true });
    fig.pile = 1;
    fig.settle();
    play.current = { t: 0, step: 0 };
    setSaid(0);
    world.wake();
    return () => {
      play.current.t = -1;
      fig.pile = 0;
      fig.left.goal = fig.right.goal = 0.08;
      world.gaze = null;
      slices.set([], { to: (): Vec3 => [0, 1.6, 0.4] });
    };
  }, [world, active]);

  useFrame((dt) => {
    const p = play.current;
    if (!world || p.t < 0) return;
    p.t += dt;
    world.wake();
    const { fig, slices } = world;
    const arms = (left: number, right: number) => {
      fig.left.goal = left;
      fig.right.goal = right;
    };
    const at = (step: number, time: number, run: () => void) => {
      if (p.step !== step || p.t < time) return;
      p.step += 1;
      run();
    };
    fig.pile = 1 - clamp((p.t - 0.5) / 1.5, 0, 1);
    at(0, 1.1, () => setSaid(1));
    at(1, 2.3, () => {
      arms(1, 1); // a good stretch
      world.gaze = [0, -0.6];
    });
    at(2, 3.2, () => {
      arms(0.04, 0.04);
      world.gaze = [0, 0.7];
      world.scan();
    });
    at(3, 4.5, () => {
      setSaid(2);
      world.gaze = null;
      slices.set(sampleSlices, { from: around });
    });
    at(4, 6.3, () => {
      arms(1, 1);
      fig.jump(1);
    });
    at(5, 7.6, () => arms(0.1, 0.84));
    if (p.step === 6) fig.right.goal = 0.84 + Math.sin((p.t - 7.6) * 10) * 0.13; // it waves at you
    at(6, 9.6, () => {
      arms(0.1, 0.12);
      p.t = -1;
    });
  });
  return said;
}

// ---------- the questions ----------

const DECADES = [0, 3, 1, 2]; // a new colour every ten years

/** One slice for every year. */
export function useYears(world: World | null, age: number | null): void {
  const years = age !== null && age >= 1 && age <= 120 ? age : 0;
  useEffect(() => {
    if (!world || age === null) return;
    const list: SliceItem[] = Array.from({ length: Math.min(years, SLICES + 20) }, (_, i) => ({ key: `year-${i}`, kind: DECADES[Math.floor(i / 10) % DECADES.length], food: "" }));
    world.slices.set(list, { from: (): Vec3 => [(Math.random() - 0.5) * 0.5, 1.5, 0.3], to: (): Vec3 => [0, 1.6, 0.4], still: !motionAllowed() });
    world.wake();
  }, [world, years, age]);
  useEffect(() => {
    if (!world || age === null) return;
    return () => world.slices.set([], { to: (): Vec3 => [0, 1.6, 0.4], still: !motionAllowed() });
    // only when the question is left
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, age === null]);
}

/** The back arrow, and a sun that rises with every answer. */
export function StartTop({ at, of, onBack }: { at?: number; of?: number; onBack: () => void }) {
  const { size } = useStage();
  const part = at !== undefined && of ? (at + 1) / (of + 1) : null;
  return (
    <StageOverlay>
      <button type="button" className="icon-btn stage-btn left" aria-label="Back" onClick={onBack}>
        <ChevronLeft />
      </button>
      {part !== null && (
        <div className="quiz-progress" role="img" aria-label={`Question ${at! + 1} of ${of}`}>
          {Array.from({ length: of! }, (_, i) => {
            const p = (i + 1) / (of! + 1);
            return <i key={i} className="quiz-dot" style={{ left: `${p * 100}%`, top: 8 + 22 * (2 * p - 1) ** 2 + (size.big ? 10 : 0) }} />;
          })}
          <i className="sun-disc" style={{ left: `${part * 100}%`, top: 8 + 22 * (2 * part - 1) ** 2 + (size.big ? 10 : 0) }} />
        </div>
      )}
    </StageOverlay>
  );
}

// ---------- results and plan ----------

/** Shows on the figure what a result is about. null = nothing. */
export function useCheckScene(world: World | null, check: CheckId | null): void {
  useEffect(() => {
    if (!world || check === null) return;
    world.mood = check === "rest" ? "sleep" : check === "daily" ? "move" : "none";
    world.tape = check === "waist" || check === "fat";
    const timer = window.setTimeout(() => (check === "bmi" || check === "fat" || check === "waist") && world.scan(), 600);
    world.wake();
    return () => {
      window.clearTimeout(timer);
      world.mood = "none";
      world.tape = false;
      world.fig.left.goal = world.fig.right.goal = 0.08;
    };
  }, [world, check]);
}

/** The whole plan as 100 slices: protein at the feet, then fibre, carbs and fat. The arms go up. */
export function usePlanScene(world: World | null, targets: Targets | null): void {
  useEffect(() => {
    if (!world || !targets) return;
    const mix = energyMix({ kcal: targets.kcal, protein: targets.protein, carbs: targets.carbs, fat: targets.fat, fiber: targets.fiber });
    const counts = splitSlices(KINDS.map((k) => mix[k]), SLICES);
    const list: SliceItem[] = counts.flatMap((n, kind) => Array.from({ length: n }, (_, i) => ({ key: `plan-${kind}-${i}`, kind, food: "" })));
    world.slices.set(list, { from: around, still: !motionAllowed() });
    world.fig.left.goal = world.fig.right.goal = 1;
    const timer = window.setTimeout(() => motionAllowed() && world.fig.jump(1), 1500);
    world.wake();
    return () => {
      window.clearTimeout(timer);
      world.fig.left.goal = world.fig.right.goal = 0.08;
      world.slices.set([], { to: (): Vec3 => [0, 1.6, 0.4], still: !motionAllowed() });
    };
    // a new object with the same numbers must not start it all again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, targets?.kcal, targets?.protein, targets?.fat, targets?.carbs]);
}
