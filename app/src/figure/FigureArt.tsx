/**
 * FigureArt.tsx - the figure as a flat drawing: in cards, and on the stage when a browser can not draw in 3D.
 * It has the same shape as the 3D figure (female, male, or in between), mitten hands with a thumb, the face of its
 * mood, and the bathroom scale when the weight is asked. Decoration: the numbers always stand next to it.
 */
import { memo } from "react";
import { KINDS } from "./mix";
import { EYE_SLOT, FILL_OF, flatFigure, HALF, SLOTS, THUMB_SLOTS } from "./skeleton";
import type { FaceMood } from "./world";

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
  eyes?: boolean; // the face (eyes, eyebrows, mouth)
  /** Slots that are lifted out, like the waist. */
  mark?: (slot: number) => boolean;
  build?: number; // -1 female, 0 in between, 1 male
  face?: FaceMood;
  scale?: boolean; // standing on a bathroom scale
}

/** Eyebrows and mouth for a mood, in drawing units. `tilt` lifts the outer ends of the eyebrows. */
const LOOKS: Record<FaceMood, { lift: number; tilt: number; mouth: "smile" | "o" | "grin" | "line"; half: number; curve: number; closed: boolean }> = {
  plain: { lift: 0, tilt: -0.06, mouth: "smile", half: 18, curve: 6, closed: false },
  funny: { lift: 5, tilt: 0.16, mouth: "grin", half: 24, curve: 12, closed: false },
  hungry: { lift: 3, tilt: -0.34, mouth: "o", half: 0, curve: 0, closed: false },
  happy: { lift: 4, tilt: 0.08, mouth: "smile", half: 22, curve: 11, closed: true },
  sleepy: { lift: -3, tilt: -0.12, mouth: "line", half: 12, curve: 0, closed: false },
  calm: { lift: -1, tilt: -0.04, mouth: "smile", half: 13, curve: 4, closed: true },
};

export const FigureArt = memo(function FigureArt({ className, kinds, planned = 0, left = 0, right = 0, eyes = true, mark, build = 0, face = "plain", scale = false }: Props) {
  const top = left > 0.6 || right > 0.6 ? 1180 : 1030;
  const wide = left > 0.2 || right > 0.2 ? 560 : 300;
  const bottom = scale ? 60 : 20;
  const lift = scale ? 34 : 0; // standing on the scale
  const slices = flatFigure(left, right, build);
  /** The colour class of a slice: its nutrient, an outline for planned food, plain, or the text colour. */
  const colourOf = (slot: number) => {
    const n = FILL_OF[slot];
    const name = kinds && n < kinds.length ? (KINDS[kinds[n]] ?? "other") : null;
    const ahead = kinds && n >= kinds.length - planned && n < kinds.length; // planned: plain with a ring of its colour
    if (mark?.(slot)) return "fill-sun";
    return name ? (ahead ? `fill-plaster ring-${name}` : `fill-${name}`) : kinds ? "fill-plaster" : "fill-ink";
  };
  const look = LOOKS[face];
  const eyeY = -SLOTS[EYE_SLOT].y * SCALE - 6;
  const mouthY = -SLOTS[EYE_SLOT - 2].y * SCALE;
  return (
    <svg className={`figure-art${className ? ` ${className}` : ""}`} viewBox={`${-wide} ${-top} ${wide * 2} ${top + bottom}`} aria-hidden="true">
      {scale && (
        <g className="flat-scale">
          <rect className="fill-plaster scale-edge" x={-210} y={-lift + 2} width={420} height={lift + 18} rx={16} />
          <rect className="fill-off" x={-40} y={-lift + 12} width={80} height={16} rx={7} />
        </g>
      )}
      <g transform={lift ? `translate(0 ${-lift})` : undefined}>
        {slices.map(({ slot, x, y, w, angle }) => {
          const width = w * SCALE;
          const thin = SLOTS[slot].limb === "arm" && Math.abs(angle) > 8;
          return (
            <rect
              key={slot}
              className={colourOf(slot)}
              x={-width / 2}
              y={-THICK / 2}
              width={width}
              height={THICK}
              rx={THICK * 0.36}
              transform={`translate(${(x * SCALE).toFixed(1)} ${(-y * SCALE).toFixed(1)})${thin ? ` rotate(${angle.toFixed(1)})` : ""}`}
            />
          );
        })}
        {THUMB_SLOTS.map((slot) => {
          // the thumb of the mitten: a small round piece at the side of the hand
          const s = slices[slot];
          const side = SLOTS[slot].side;
          return (
            <ellipse
              key={slot}
              className={colourOf(slot)}
              cx={0}
              cy={0}
              rx={7}
              ry={14}
              transform={`translate(${(s.x * SCALE + side * (s.w * SCALE * 0.5 + 2)).toFixed(1)} ${(-s.y * SCALE + 6).toFixed(1)}) rotate(${(s.angle - side * 28).toFixed(1)})`}
            />
          );
        })}
        {eyes && (
          <g className="flat-face">
            {[-1, 1].map((side) =>
              look.closed ? (
                <path key={`e${side}`} className="stroke-eye" d={`M${side * 22 - 9} ${eyeY + 2}q9 -9 18 0`} />
              ) : (
                <ellipse key={`e${side}`} className="fill-eye" cx={side * 22} cy={eyeY} rx="8" ry={face === "sleepy" ? 5 : 12} />
              ),
            )}
            {[-1, 1].map((side) => (
              <rect
                key={`b${side}`}
                className="fill-eye"
                x={-12}
                y={-3.5}
                width={24}
                height={7}
                rx={3.5}
                transform={`translate(${side * 22} ${eyeY - 22 - look.lift}) rotate(${(-side * look.tilt * 57.3).toFixed(1)})`}
              />
            ))}
            {look.mouth === "o" ? (
              <ellipse className="fill-eye" cx={0} cy={mouthY} rx={7} ry={8} />
            ) : (
              <>
                <path className="stroke-eye" d={`M${-look.half} ${mouthY - look.curve * 0.4}Q0 ${mouthY + look.curve * 1.6} ${look.half} ${mouthY - look.curve * 0.4}`} />
                {look.mouth === "grin" && <ellipse className="fill-eye" cx={0} cy={mouthY + 4} rx={12} ry={6} />}
              </>
            )}
          </g>
        )}
      </g>
    </svg>
  );
});
