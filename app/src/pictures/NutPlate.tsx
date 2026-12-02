/**
 * NutPlate.tsx - an amount of nuts or seeds on a plate, drawn one by one.
 *
 * The area is true: twice as much food covers twice the area. Circles on the plate show where a teaspoon, a tablespoon,
 * a handful and 100 g end. The view zooms by itself, so a spoon of chia is as easy to see as 100 g of almonds.
 * Press and hold to pour more: the pieces drop out of your finger, and the others make room. They move aside for a finger.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useColors } from "../components/colors";
import { placeAt, springStep, useCanvas, type Frame } from "../components/useCanvas";
import { artParts, nutSvgFile } from "./nutDrawings";
import { ringPlaces, ringsFor } from "./rings";

const SPRITE = 160; // pixels
const HOLD_MS = 260; // longer than this is "hold to pour"
const THICK = 10; // the edge of the plate, in pixels

/** One piece: its place (1 = one piece wide), how big it has grown, and how far it is from its place in pixels. */
interface Piece {
  homeX: number;
  homeY: number;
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
  active?: number; // the grams of the chosen measure: its circle is always named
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

export function NutPlate({ art, count, gramsEach, rings, active, label, onPour }: Props) {
  const colors = useColors();
  const sprites = useSprites(art);
  const pieces = useRef<Piece[]>([]);
  const placed = useRef(0); // for how many pieces the places were worked out
  const view = useRef({ spacing: 0, speed: 0, art });
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const hold = useRef<{ start: number; pouring: boolean } | null>(null);
  const marks = useMemo(() => [...rings].sort((a, b) => a.grams - b.grams), [rings]);

  /** The radius of a heap of so many grams. */
  const heap = (grams: number, spacing: number) => (ringsFor(Math.max(grams / gramsEach, 1)) + 0.55) * spacing;

  function drawPlate(f: Frame, R: number) {
    const { ctx } = f;
    ctx.fillStyle = colors.edge;
    ctx.beginPath();
    ctx.arc(0, THICK, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.card;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
  }

  /** The circles of the measures, under the pieces. */
  function drawMarks(f: Frame, R: number, spacing: number) {
    const { ctx } = f;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = colors["line-strong"];
    for (const mark of marks) {
      const r = heap(mark.grams, spacing);
      if (r > R * 0.98 || r < R * 0.16) continue;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** The names of the circles, on top: the chosen measure first, then the bigger ones, as long as there is room. */
  function drawNames(f: Frame, R: number, spacing: number) {
    const { ctx } = f;
    ctx.font = "600 13px 'Hanken Grotesk Variable', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const named: number[] = [];
    const order = [...marks].sort((m, n) => Number(n.grams === active) - Number(m.grams === active) || n.grams - m.grams);
    for (const mark of order) {
      const r = heap(mark.grams, spacing);
      if (r > R * 0.98 || r < R * 0.16 || named.some((other) => Math.abs(other - r) < 27)) continue;
      named.push(r);
      const w = ctx.measureText(mark.label).width + 16;
      ctx.fillStyle = colors.ink;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -r - 11, w, 22, 7);
      ctx.fill();
      ctx.fillStyle = colors.page;
      ctx.fillText(mark.label, 0, -r + 0.5);
    }
  }

  function draw(f: Frame) {
    const { ctx, width, height, dt, still } = f;
    const v = view.current;
    const R = Math.min(width, height - THICK) * 0.48;
    const cx = width / 2;
    const cy = (height - THICK) / 2;
    let calm = pointer.current === null && hold.current === null && sprites.length > 0;
    // zoom: the pieces fill most of the plate, but a single one never gets huge
    const want = Math.min((R * 0.84) / (ringsFor(count) + 0.55), R * 0.34);
    if (v.art !== art) {
      v.art = art;
      pieces.current = []; // another nut: they drop onto the plate again
      placed.current = 0;
    }
    if (still || v.spacing === 0) v.spacing = want;
    else [v.spacing, v.speed] = springStep(v.spacing, v.speed, want, dt, 60, 13);
    if (Math.abs(v.speed) > 0.05) calm = false;
    if (hold.current && onPour) {
      if (!hold.current.pouring && performance.now() - hold.current.start > HOLD_MS) hold.current.pouring = true;
      if (hold.current.pouring) onPour(dt);
    }

    placeAt(f, cx, cy, 0);
    drawPlate(f, R);
    drawMarks(f, R, v.spacing);

    const p = pointer.current;
    if (placed.current !== count) {
      placed.current = count;
      ringPlaces(count).forEach((home, i) => {
        const b = pieces.current[i];
        if (b) {
          // it has a new place: it starts where it lies now and rolls there
          b.x += (b.homeX - home.x) * v.spacing;
          b.y += (b.homeY - home.y) * v.spacing;
          b.homeX = home.x;
          b.homeY = home.y;
          return;
        }
        // a new one comes out of the finger, or from above
        const from = p && hold.current?.pouring ? p : { x: Math.sin(i * 12.9) * R * 0.5, y: -R * 1.2 };
        pieces.current.push({ homeX: home.x, homeY: home.y, grown: still ? 1 : 0.2, speed: 0, x: from.x - home.x * v.spacing, vx: 0, y: from.y - home.y * v.spacing, vy: 0 });
      });
    }
    pieces.current.forEach((b, i) => {
      const there = i < count;
      if (still) b.grown = there ? 1 : 0;
      else [b.grown, b.speed] = springStep(b.grown, b.speed, there ? 1 : 0, dt, 130, 15);
      if (Math.abs(b.speed) > 0.02) calm = false;
      if (!sprites.length || b.grown < 0.02) return;
      const hx = b.homeX * v.spacing;
      const hy = b.homeY * v.spacing;
      const [px, py] = p && !hold.current?.pouring ? push(hx - p.x, hy - p.y) : [0, 0];
      if (still) [b.x, b.y] = [0, 0];
      else {
        [b.x, b.vx] = springStep(b.x, b.vx, px, dt, 150, 15);
        [b.y, b.vy] = springStep(b.y, b.vy, py, dt, 150, 15);
        if (Math.abs(b.vx) + Math.abs(b.vy) > 1) calm = false;
      }
      const size = v.spacing * 1.08 * b.grown;
      // every piece lies a bit differently, and rolls while it moves
      placeAt(f, cx + hx + b.x, cy + hy + b.y, i * 2.1 + (b.x + b.y) * 0.03);
      ctx.drawImage(sprites[i % sprites.length], -size / 2, -size / 2, size, size);
    });
    placeAt(f, cx, cy, 0);
    if (pieces.current.length > count + 260) pieces.current.length = count;
    drawNames(f, R, v.spacing);
    return calm;
  }

  const { canvasRef, redraw } = useCanvas(draw);

  function place(e: PointerEvent<HTMLCanvasElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - (box.height - THICK) / 2 };
  }
  const stop = () => {
    hold.current = null;
    pointer.current = null;
    redraw();
  };

  return (
    <canvas
      ref={canvasRef}
      className="nut-plate"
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
        redraw(); // the plate may be asleep: the pieces move aside for the finger or the mouse
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}

/** How far a piece moves away from a finger that is dx, dy away from it. */
function push(dx: number, dy: number): [number, number] {
  const d = Math.hypot(dx, dy) || 1;
  if (d >= 54) return [0, 0];
  const far = (1 - d / 54) ** 2 * 18;
  return [(dx / d) * far, (dy / d) * far];
}
