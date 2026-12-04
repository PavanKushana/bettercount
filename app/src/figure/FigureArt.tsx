/**
 * FigureArt.tsx - the figure as a flat drawing: in cards, and on the stage when a browser can not draw in 3D.
 * Decoration: the numbers always stand next to it.
 */
import { memo } from "react";
import { KINDS } from "./mix";
import { EYE_SLOT, FILL_OF, flatFigure, HALF, SLOTS } from "./skeleton";

const SCALE = 1000; // the drawing is 1000 high per figure height
const THICK = HALF * 2 * SCALE;

interface Props {
  className?: string;
  /** The coloured slices from the feet up. Without it the whole figure has the colour of the text. */
  kinds?: readonly number[];
  /** How many of the last `kinds` are planned food (not eaten yet): drawn as outlines. */
  planned?: number;
  left?: number; // the arms: 0 = hanging, 1 = up
  right?: number;
  eyes?: boolean;
  /** Slots that are lifted out, like the waist. */
  mark?: (slot: number) => boolean;
}

export const FigureArt = memo(function FigureArt({ className, kinds, planned = 0, left = 0, right = 0, eyes = true, mark }: Props) {
  const top = left > 0.6 || right > 0.6 ? 1180 : 1030;
  const wide = left > 0.2 || right > 0.2 ? 560 : 300;
  return (
    <svg className={`figure-art${className ? ` ${className}` : ""}`} viewBox={`${-wide} ${-top} ${wide * 2} ${top + 20}`} aria-hidden="true">
      {flatFigure(left, right).map(({ slot, x, y, w, angle }) => {
        const width = w * SCALE;
        const n = FILL_OF[slot];
        const name = kinds && n < kinds.length ? (KINDS[kinds[n]] ?? "other") : null;
        const ahead = kinds && n >= kinds.length - planned && n < kinds.length; // planned: plain with a ring of its colour
        const kind = name ? (ahead ? `fill-plaster ring-${name}` : `fill-${name}`) : kinds ? "fill-plaster" : "fill-ink";
        const thin = SLOTS[slot].limb === "arm" && Math.abs(angle) > 8;
        return (
          <rect
            key={slot}
            className={mark?.(slot) ? "fill-sun" : kind}
            x={-width / 2}
            y={-THICK / 2}
            width={width}
            height={THICK}
            rx={THICK * 0.36}
            transform={`translate(${(x * SCALE).toFixed(1)} ${(-y * SCALE).toFixed(1)})${thin ? ` rotate(${angle.toFixed(1)})` : ""}`}
          />
        );
      })}
      {eyes && [-1, 1].map((side) => <ellipse key={side} className="fill-eye" cx={side * 22} cy={-SLOTS[EYE_SLOT].y * SCALE - 6} rx="8" ry="12" />)}
    </svg>
  );
});
