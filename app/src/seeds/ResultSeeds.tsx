/**
 * ResultSeeds.tsx - a big quiet seed head for the corner of a coloured card. Decoration only.
 */
import { spacingFor } from "./golden";
import { seedPath } from "./seedPath";

const SEEDS = 89; // a Fibonacci number: the spirals close nicely
const PATH = Array.from({ length: SEEDS }, (_, i) => seedPath(i, spacingFor(SEEDS, 98), 100, 100, 98)).join("");

export function ResultSeeds() {
  return (
    <svg className="result-seeds" viewBox="0 0 200 200" aria-hidden="true">
      <path d={PATH} />
    </svg>
  );
}
