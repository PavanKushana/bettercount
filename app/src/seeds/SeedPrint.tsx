/**
 * SeedPrint.tsx - the little seed head of one food: 21 seeds, coloured by where its calories come from.
 * Butter is all fat, rice nearly all carbs, lentils a mix: you see what a food is made of before you read a number.
 * Nuts and seeds show their own drawing instead.
 */
import { memo, type CSSProperties } from "react";
import { artOfFood } from "../lib/nuts";
import type { Nutrients } from "../lib/types";
import { spacingFor } from "./golden";
import { SEED_KINDS, seedCounts } from "./mix";
import { NutArt } from "./NutArt";
import { seedPath } from "./seedPath";

const SEEDS = 21;
const DISC = 24; // the drawing is 48 x 48
const PATHS = Array.from({ length: SEEDS }, (_, i) => seedPath(i, spacingFor(SEEDS, DISC - 2.5), DISC, DISC, DISC));

type Mix = Pick<Nutrients, "kcal" | "protein" | "carbs" | "fat" | "fiber">;

/** The seed head itself. Decoration: the numbers are always next to it. */
export const SeedPrint = memo(function SeedPrint({ n, size = 44, className }: { n: Mix; size?: number; className?: string }) {
  const counts = seedCounts(n, SEEDS);
  const total = counts.reduce((s, c) => s + c, 0);
  let next = 0;
  return (
    <svg className={`seed-print${className ? ` ${className}` : ""}`} viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <circle cx="24" cy="24" r="24" className="disc" />
      {total === 0 && <path d={PATHS.join("")} className="seed-empty" />}
      {SEED_KINDS.map((kind, k) => {
        const from = next;
        next += counts[k];
        return counts[k] > 0 ? <path key={kind} d={PATHS.slice(from, next).join("")} className={`seed-${kind}`} /> : null;
      })}
    </svg>
  );
});

/** The picture of a food in a list: its own drawing if there is one, otherwise its seed head. */
export function FoodPicture({ foodId, n, size = 44 }: { foodId: string; n: Mix; size?: number }) {
  const art = artOfFood(foodId);
  if (!art) return <SeedPrint n={n} size={size} />;
  return (
    <span className="nut-dot" style={{ "--dot": `${size}px` } as CSSProperties}>
      <NutArt art={art} size={Math.round(size * 0.68)} />
    </span>
  );
}
