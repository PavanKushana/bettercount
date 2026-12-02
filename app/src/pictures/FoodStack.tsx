/**
 * FoodStack.tsx - the little stack of one food: ten plates, coloured by where its calories come from.
 * Butter is all fat, rice nearly all carbs, lentils a mix: you see what a food is made of before you read a number.
 * Nuts and seeds show their own drawing instead.
 */
import { memo, type CSSProperties } from "react";
import { KINDS, sliceCounts } from "../figure/mix";
import { artOfFood } from "../lib/nuts";
import type { Nutrients } from "../lib/types";
import { NutArt } from "./NutArt";

const PLATES = 10;
const HIGH = 3.6; // the drawing is 48 x 48
const GAP = 1.2;
const R = 1.5;
/** Nobody stacks plates perfectly. */
const SHIFT = [0, 1.4, -0.9, 0.7, -1.6, 1, -0.5, 1.5, -1.1, 0.4];

/** One plate as a path, counted from the bottom. */
function plate(i: number): string {
  const x = 4 + SHIFT[i];
  const y = 48 - 0.6 - (i + 1) * HIGH - i * GAP;
  const w = 40;
  return `M${x + R} ${y.toFixed(1)}h${w - 2 * R}a${R} ${R} 0 0 1 ${R} ${R}v${(HIGH - 2 * R).toFixed(1)}a${R} ${R} 0 0 1 -${R} ${R}h-${w - 2 * R}a${R} ${R} 0 0 1 -${R} -${R}v-${(HIGH - 2 * R).toFixed(1)}a${R} ${R} 0 0 1 ${R} -${R}z`;
}
const PATHS = Array.from({ length: PLATES }, (_, i) => plate(i));

type Mix = Pick<Nutrients, "kcal" | "protein" | "carbs" | "fat" | "fiber">;

/** The stack itself. Decoration: the numbers are always next to it. */
export const FoodStack = memo(function FoodStack({ n, size = 44, className }: { n: Mix; size?: number; className?: string }) {
  const counts = sliceCounts(n, PLATES);
  const total = counts.reduce((s, c) => s + c, 0);
  let next = 0;
  return (
    <svg className={`food-stack${className ? ` ${className}` : ""}`} viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      {total === 0 && <path d={PATHS.join("")} className="fill-off" />}
      {KINDS.map((kind, k) => {
        const from = next;
        next += counts[k];
        return counts[k] > 0 ? <path key={kind} d={PATHS.slice(from, next).join("")} className={`fill-${kind}`} /> : null;
      })}
    </svg>
  );
});

/** The picture of a food in a list: its own drawing if there is one, otherwise its stack. */
export function FoodPicture({ foodId, n, size = 44 }: { foodId: string; n: Mix; size?: number }) {
  const art = artOfFood(foodId);
  if (!art) return <FoodStack n={n} size={size} />;
  return (
    <span className="nut-dot" style={{ "--dot": `${size}px` } as CSSProperties}>
      <NutArt art={art} size={Math.round(size * 0.68)} />
    </span>
  );
}
