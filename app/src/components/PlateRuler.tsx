/**
 * PlateRuler.tsx - a ruler made of plates. Drag it left and right (it keeps rolling a little), turn the mouse wheel,
 * or use the arrow keys. The plates near the middle rise towards the finger, so the chosen value is easy to see.
 * It always stands next to a normal number box, so nobody has to drag.
 */
import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { useColors } from "./colors";
import { useCanvas, type Frame } from "./useCanvas";

const GAP = 11; // pixels between two steps
const FLOOR = 24; // pixels under the plates, for the numbers

interface Props {
  label: string;
  value: number | null; // null = nothing chosen yet, the ruler stands at `start`
  start: number;
  min: number;
  max: number;
  step: number;
  bigEvery: number; // every how many steps there is a bigger plate with a number
  text: (value: number) => string; // what stands above the ruler and what a screen reader says
  mark: (value: number) => string; // the small numbers under the bigger plates
  empty?: string; // what stands above it while nothing is chosen
  onChange: (value: number) => void;
}

export function PlateRuler({ label, value, start, min, max, step, bigEvery, text, mark, empty, onChange }: Props) {
  const colors = useColors();
  const shown = value === null ? start : Math.min(Math.max(value, min), max);
  const at = useRef(shown); // the value under the middle, also between two steps while it moves
  const speed = useRef(0); // in values a second
  const drag = useRef<{ x: number; time: number } | null>(null);
  const reported = useRef(shown);
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });

  const round = (v: number) => Math.round(Math.min(Math.max(v, min), max) / step) * step;
  const clean = (v: number) => Number(round(v).toFixed(4));

  /** Tells the parent about a new step, with a tiny buzz on phones that can. */
  function report(v: number) {
    const next = clean(v);
    if (next === reported.current) return;
    reported.current = next;
    navigator.vibrate?.(3);
    change.current(next);
  }

  /** Moves the ruler by its own speed, or lets it settle on the nearest step. */
  function roll(f: Frame) {
    if (shown !== reported.current && !drag.current) {
      reported.current = shown; // changed from outside (typed into the box): roll there
      speed.current = 0;
    }
    if (drag.current) return;
    if (!f.still && Math.abs(speed.current) > step * 2) {
      at.current += speed.current * f.dt;
      speed.current *= Math.exp(-f.dt * 3.4);
      if (at.current < min || at.current > max) speed.current = 0;
      at.current = Math.min(Math.max(at.current, min), max);
      report(at.current);
    } else {
      speed.current = 0;
      at.current = f.still ? reported.current : at.current + (reported.current - at.current) * Math.min(f.dt * 14, 1);
    }
  }

  function draw(f: Frame) {
    const { ctx, width, height } = f;
    roll(f);
    const perPixel = step / GAP;
    const middle = width / 2;
    const from = Math.ceil((at.current - middle * perPixel) / step);
    const to = Math.floor((at.current + middle * perPixel) / step);
    ctx.textAlign = "center";
    ctx.font = "600 13px 'Hanken Grotesk Variable', system-ui, sans-serif";
    for (let k = from; k <= to; k++) {
      const v = k * step;
      if (v < min - 1e-6 || v > max + 1e-6) continue;
      const x = middle + (v - at.current) / perPixel;
      const off = Math.abs(x - middle);
      const near = Math.exp(-((off / 30) ** 2));
      const big = k % bigEvery === 0;
      const chosen = Math.abs(v - reported.current) < step / 2;
      const tall = (big ? 26 : 16) + near * 24;
      const wide = 5 + near * 2.5;
      ctx.globalAlpha = chosen ? 1 : Math.min(1, (big ? 0.62 : 0.34) + near * 0.3) * Math.min(1, Math.max(0.08, 1.15 - off / middle));
      ctx.fillStyle = chosen ? colors.sun : colors.ink;
      ctx.beginPath();
      ctx.roundRect(x - wide / 2, height - FLOOR - tall, wide, tall, 2.5);
      ctx.fill();
      if (!big) continue;
      ctx.globalAlpha = Math.max(0, Math.min(0.9, 1.15 - off / middle));
      ctx.fillStyle = colors.ink;
      ctx.fillText(mark(v), x, height - 5);
    }
    ctx.globalAlpha = 1;
    return !drag.current && speed.current === 0 && Math.abs(at.current - reported.current) < step / 50;
  }

  const { canvasRef, redraw } = useCanvas(draw);

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, time: e.timeStamp };
    speed.current = 0;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const moved = (-(e.clientX - d.x) * step) / GAP;
    const seconds = Math.max((e.timeStamp - d.time) / 1000, 0.008);
    speed.current = speed.current * 0.5 + (moved / seconds) * 0.5;
    at.current = Math.min(Math.max(at.current + moved, min), max);
    drag.current = { x: e.clientX, time: e.timeStamp };
    report(at.current);
    redraw();
  };
  const onUp = () => {
    drag.current = null;
    redraw();
  };
  const onKey = (e: KeyboardEvent) => {
    const steps = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: bigEvery, PageDown: -bigEvery }[e.key];
    if (!steps) return;
    e.preventDefault();
    report((value ?? start) + steps * step);
  };

  return (
    <div
      className="ruler"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={shown}
      aria-valuetext={value === null && empty ? "not chosen yet" : text(shown)}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={onKey}
      onWheel={(e) => report((value ?? start) + (Math.sign(e.deltaY) || Math.sign(e.deltaX)) * step)}
    >
      <canvas ref={canvasRef} aria-hidden="true" />
      <span className="ruler-read" aria-hidden="true">
        {value === null && empty ? empty : text(shown)}
      </span>
    </div>
  );
}
