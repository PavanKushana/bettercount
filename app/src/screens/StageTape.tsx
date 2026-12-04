/**
 * StageTape.tsx - the measuring tape beside the figure: how tall it is, and where the waist is measured.
 * With onChange it can be pulled up and down (the question about your height); pulling the head does the same.
 */
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp } from "../figure/maths";
import { SLOTS, WAIST_SLOT } from "../figure/skeleton";
import { StageOverlay, useFrame, useStage } from "../figure/Stage";
import { formatHeight, type HeightUnit } from "../lib/units";

/** The figure is 1 high and stands for this many centimetres. */
export const CM_PER_HEIGHT = 178;
export const TAPE_MIN = 120;
export const TAPE_MAX = 220;

/** Where things are on the stage right now, in pixels. The camera glides, so this changes. */
interface View {
  floor: number;
  perCm: number;
  tape: number;
  head: number;
  waistX: number;
  waistY: number;
  edge: number;
}

interface Props {
  cm: number | null;
  unit: HeightUnit;
  waist?: string | null; // "84 cm"
  onChange?: (cm: number) => void;
}

export function StageTape({ cm, unit, waist, onChange }: Props) {
  const { world, size } = useStage();
  const [view, setView] = useState<View | null>(null);
  const [held, setHeld] = useState(false);
  const known = cm !== null && cm >= 50 && cm <= 260;
  const shown = known ? clamp(cm, TAPE_MIN, TAPE_MAX) : 170;

  useFrame(() => {
    if (!world) return;
    const at = (x: number, y: number) => world.camera.project([x, y, 0]);
    const [, floor] = at(0, 0);
    const waistAt = at(-world.fig.shape.rx[WAIST_SLOT] - 0.02, SLOTS[WAIST_SLOT].y * world.fig.tall);
    const next: View = {
      floor,
      perCm: (floor - at(0, 1)[1]) / CM_PER_HEIGHT,
      tape: Math.min(size.width - 16, at(0.42, 0.5)[0] + 64),
      head: at(0.07, 0)[0],
      waistX: waistAt[0],
      waistY: waistAt[1],
      edge: Math.max(86, at(-0.3, 0.6)[0]),
    };
    // only draw again when something moved by a visible bit
    if (!view || (Object.keys(next) as (keyof View)[]).some((k) => Math.abs(next[k] - view[k]) > (k === "perCm" ? 0.002 : 0.4))) setView(next);
  });

  if (!view) return null;
  const y = (c: number) => view.floor - c * view.perCm;
  const top = y(shown);

  /** The height under a finger. */
  function pull(e: PointerEvent<HTMLDivElement>) {
    const stage = e.currentTarget.parentElement!.getBoundingClientRect();
    onChange?.(Math.round(clamp((view!.floor - (e.clientY - stage.top)) / view!.perCm, TAPE_MIN, TAPE_MAX)));
  }
  function onKey(e: KeyboardEvent) {
    const steps = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (!steps) return;
    e.preventDefault();
    onChange?.(clamp((known ? Math.round(cm) : 170) + steps, TAPE_MIN, TAPE_MAX));
  }

  return (
    <StageOverlay>
      <svg className="stage-tape" viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
        {Array.from({ length: 23 }, (_, i) => {
          const c = i * 10;
          const big = c % 50 === 0;
          const free = y(c) > top + 8 || y(c) < top - 48; // not under the reading
          if (!free && (known || onChange)) return null;
          return (
            <g key={c}>
              <line className={big ? "big" : undefined} x1={view.tape - (big ? 26 : 14)} x2={view.tape} y1={y(c)} y2={y(c)} />
              {big && c > 0 && (
                <text x={view.tape - 34} y={y(c) + 4} textAnchor="end">
                  {c}
                </text>
              )}
            </g>
          );
        })}
        {(known || onChange) && (
          <>
            <line className="big" x1={view.head} x2={view.tape} y1={top} y2={top} />
            <circle className="fill-sun" cx={view.tape} cy={top} r={onChange ? 11 : 8} />
            <text className="reading" x={view.tape} y={top - 18} textAnchor="end">
              {known ? formatHeight(cm, unit) : "Pull me"}
            </text>
          </>
        )}
        {waist && (
          <>
            <line className="big" x1={view.edge} x2={view.waistX} y1={view.waistY} y2={view.waistY} />
            <text className="reading waist" x={view.edge - 7} y={view.waistY + 6} textAnchor="end">
              {waist}
            </text>
          </>
        )}
      </svg>
      {onChange && (
        <div
          className={held ? "height-slider held" : "height-slider"}
          role="slider"
          tabIndex={0}
          aria-label="Height, pull the figure up"
          aria-orientation="vertical"
          aria-valuemin={TAPE_MIN}
          aria-valuemax={TAPE_MAX}
          aria-valuenow={Math.round(shown)}
          aria-valuetext={known ? formatHeight(cm, unit) : "not chosen yet"}
          style={{ left: view.tape - 84 }}
          onKeyDown={onKey}
          onPointerDown={(e) => {
            setHeld(true);
            e.currentTarget.setPointerCapture?.(e.pointerId);
            pull(e);
          }}
          onPointerMove={(e) => held && pull(e)}
          onPointerUp={() => setHeld(false)}
          onPointerCancel={() => setHeld(false)}
        />
      )}
    </StageOverlay>
  );
}
