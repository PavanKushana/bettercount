/**
 * NutRosette.tsx - an amount of nuts or seeds, drawn one by one in a golden spiral.
 *
 * The area is true: twice as much food covers twice the area. Rings show where a teaspoon, a tablespoon, a handful and
 * 100 g end. The view zooms by itself, so a spoon of chia is as easy to see as 100 g of almonds.
 * Press and hold to pour more; the seeds move aside for a finger.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useColors } from "./colors";
import { seedAngle, seedRadius } from "./golden";
import { artParts, nutSvgFile } from "./nutDrawings";
import { placeAt, springStep, useCanvas, type Frame } from "./useCanvas";

const SPRITE = 160; // pixels
const HOLD_MS = 260; // longer than this is "hold to pour"

interface Piece {
  grown: number;
  speed: number;
  x: number;
  vx: number;
  y: number;
  vy: number;
}

export interface RingMark {
  label: string;
  grams: number;
}

interface Props {
  art: string;
  count: number; // how many are drawn
  gramsEach: number; // what one drawn nut stands for
  rings: RingMark[];
  active?: number; // the grams of the chosen measure: its ring is always named
  label: string; // the picture in words
  onPour?: (seconds: number) => void; // called while the person holds, with the time since the last call
}

/** One drawing as a finished picture. Drawing the SVG itself hundreds of times a second would be far too slow. */
async function nutSprite(art: string): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(nutSvgFile(art, SPRITE))}`;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SPRITE;
  canvas.getContext("2d")?.drawImage(img, 0, 0, SPRITE, SPRITE);
  return canvas;
}

/** The drawings of a nut as pictures a canvas can stamp. Empty until they are ready. */
function useSprites(art: string): HTMLCanvasElement[] {
  const [sprites, setSprites] = useState<HTMLCanvasElement[]>([]);
  useEffect(() => {
    let wanted = true;
    Promise.all(artParts(art).map(nutSprite)).then(
      (list) => wanted && setSprites(list),
      () => undefined, // a picture that can not be made: the numbers still stand next to it
    );
    return () => {
      wanted = false;
    };
  }, [art]);
  return sprites;
}

export function NutRosette({ art, count, gramsEach, rings, active, label, onPour }: Props) {
  const colors = useColors();
  const sprites = useSprites(art);
  const pieces = useRef<Piece[]>([]);
  const view = useRef({ spacing: 0, speed: 0, art, turn: 0 });
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const hold = useRef<{ start: number; pouring: boolean } | null>(null);
  const marks = useMemo(() => [...rings].sort((a, b) => a.grams - b.grams), [rings]);

  function draw(f: Frame) {
    const { ctx, width, height, time, dt, still } = f;
    const v = view.current;
    let calm = pointer.current === null && hold.current === null && sprites.length > 0;
    const R = Math.min(width, height) * 0.43;
    // zoom: the pieces fill about the whole stage, but a single one never gets huge
    const want = Math.min((R * 0.96) / Math.sqrt(count + 0.5), R * 0.3);
    if (v.art !== art) {
      v.art = art;
      pieces.current = []; // another nut: they grow again from the middle
    }
    if (still || v.spacing === 0) v.spacing = want;
    else [v.spacing, v.speed] = springStep(v.spacing, v.speed, want, dt, 60, 13);
    if (Math.abs(v.speed) > 0.05) calm = false;
    if (!still) v.turn += dt * 0.02;

    if (hold.current && onPour) {
      if (!hold.current.pouring && performance.now() - hold.current.start > HOLD_MS) hold.current.pouring = true;
      if (hold.current.pouring) onPour(dt);
    }

    ctx.translate(width / 2, height / 2);

    // the rings, under the pieces
    ctx.lineWidth = 1.5;
    ctx.font = "600 12px Recursive, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const mark of marks) {
      const r = v.spacing * Math.sqrt(mark.grams / gramsEach + 0.5) + v.spacing * 0.5;
      if (r > R * 1.12 || r < R * 0.16) continue;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 7);
      ctx.setLineDash([2, 6]);
      ctx.lineCap = "round";
      ctx.strokeStyle = colors["line-strong"];
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // the pieces
    while (pieces.current.length < count) pieces.current.push({ grown: 0, speed: 0, x: 0, vx: 0, y: 0, vy: 0 });
    let i = -1;
    for (const b of pieces.current) {
      i += 1;
      const there = i < count;
      if (still) b.grown = there ? 1 : 0;
      else [b.grown, b.speed] = springStep(b.grown, b.speed, there ? 1 : 0, dt, 110, 14);
      if (Math.abs(b.speed) > 0.02) calm = false;
      if (!sprites.length || b.grown < 0.02) continue;
      const r = seedRadius(i, v.spacing) * Math.min(0.4 + 0.6 * b.grown, 1.05);
      const a = seedAngle(i) + v.turn;
      const hx = r * Math.cos(a);
      const hy = r * Math.sin(a);
      let px = 0;
      let py = 0;
      const p = pointer.current;
      if (p && !hold.current?.pouring) {
        const dx = hx - p.x;
        const dy = hy - p.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 54) {
          const f = (1 - d / 54) ** 2 * 16;
          px = (dx / d) * f;
          py = (dy / d) * f;
        }
      }
      if (!still) {
        [b.x, b.vx] = springStep(b.x, b.vx, px, dt, 190, 15);
        [b.y, b.vy] = springStep(b.y, b.vy, py, dt, 190, 15);
      }
      const length = v.spacing * 1.78 * b.grown;
      const sprite = sprites[i % sprites.length];
      placeAt(f, width / 2 + hx + b.x, height / 2 + hy + b.y, a + Math.PI / 2 + (still ? 0 : Math.sin(time * 0.9 + i) * 0.02) + b.x * 0.02);
      ctx.drawImage(sprite, -length / 2, -length / 2, length, length);
    }
    placeAt(f, width / 2, height / 2, 0);
    if (pieces.current.length > count + 260) pieces.current.length = count;

    // the names of the rings, on top: the chosen measure first, then the bigger ones, as long as there is room
    const named: number[] = [];
    const order = [...marks].sort((m, n) => Number(n.grams === active) - Number(m.grams === active) || n.grams - m.grams);
    for (const mark of order) {
      const r = v.spacing * Math.sqrt(mark.grams / gramsEach + 0.5) + v.spacing * 0.5;
      if (r > R * 1.12 || r < R * 0.16 || named.some((other) => Math.abs(other - r) < 25)) continue;
      named.push(r);
      const w = ctx.measureText(mark.label).width + 14;
      ctx.fillStyle = colors.page;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -r - 10, w, 20, [10, 4, 10, 4]);
      ctx.fill();
      ctx.fillStyle = colors.ink;
      ctx.fillText(mark.label, 0, -r + 0.5);
    }
    return calm;
  }

  const { canvasRef, redraw } = useCanvas(draw);

  function place(e: PointerEvent<HTMLCanvasElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2 };
  }
  const stop = () => {
    hold.current = null;
    pointer.current = null;
    redraw();
  };

  return (
    <canvas
      ref={canvasRef}
      className="nut-rosette"
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        pointer.current = place(e);
        hold.current = { start: performance.now(), pouring: false };
        e.currentTarget.setPointerCapture?.(e.pointerId);
        redraw();
      }}
      onPointerMove={(e) => {
        pointer.current = place(e);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}
