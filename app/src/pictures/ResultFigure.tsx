/**
 * ResultFigure.tsx - the figure in the corner of a coloured card. The slices a result is about are lifted out.
 * Decoration only.
 */
import type { CheckId } from "../lib/body";
import { FigureArt } from "../figure/FigureArt";
import { SLOTS } from "../figure/skeleton";
import { useStage } from "../figure/Stage";

/** Which slices belong to a check. */
const MARKS: Partial<Record<CheckId, (slot: number) => boolean>> = {
  waist: (i) => SLOTS[i].limb === "torso" && SLOTS[i].y > 0.58 && SLOTS[i].y < 0.66,
  fat: (i) => (SLOTS[i].limb === "torso" && SLOTS[i].y > 0.5 && SLOTS[i].y < 0.7) || SLOTS[i].limb === "neck",
};

export function ResultFigure({ check, up }: { check?: CheckId; up?: boolean }) {
  const arms = up ? 0.96 : 0.08;
  const { build } = useStage(); // the same shape as the figure on the stage
  return <FigureArt className="result-figure" left={arms} right={arms} eyes={false} mark={check && MARKS[check]} build={build} />;
}
