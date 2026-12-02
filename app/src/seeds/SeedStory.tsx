/**
 * SeedStory.tsx - the welcome animation: 340 seeds that keep finding a new shape.
 *   1. a flower in bloom
 *   2. a person ("know your body")
 *   3. a bowl of food ("eat for it")
 * The same seeds travel from shape to shape. They move aside for a finger, and a tap goes to the next shape.
 * With "reduce motion" the flower stands still.
 */
import { useEffect, useMemo, useRef, type PointerEvent } from "react";
import { useColors, type ColorName } from "./colors";
import { seedSprite, stamp } from "./draw";
import { seedAngle, seedRadius, shortTurn, spacingFor } from "./golden";
import { placeAt, springStep, useCanvas, type Frame } from "./useCanvas";

export type StoryPart = "flower" | "person" | "bowl";
const PARTS: StoryPart[] = ["flower", "person", "bowl"];
const PART_SECONDS = 4.4;
const COUNT = 340;

/** Where a seed stands in a shape: x and y from -1 to 1, the way it points, its size and its colour. */
interface Spot {
  x: number;
  y: number;
  a: number;
  size: number;
  color: SpriteName;
}
const SPRITE_COLORS = ["seed-protein", "seed-fiber", "seed-fat", "seed-carbs", "ink", "petal-2", "leaf-2"] as const satisfies readonly ColorName[];
type SpriteName = (typeof SPRITE_COLORS)[number];

// ---------- the three shapes ----------

/** The flower: 230 seeds in colour rings, then a ring of petals and a ring of leaves. */
function flowerSpots(): Spot[] {
  const spots: Spot[] = [];
  const inner = 232;
  const spacing = spacingFor(inner, 0.66);
  for (let i = 0; i < inner; i++) {
    const r = seedRadius(i, spacing);
    const a = seedAngle(i);
    const color: SpriteName = i < 48 ? "seed-protein" : i < 62 ? "seed-fiber" : i < 158 ? "seed-carbs" : "seed-fat";
    spots.push({ x: r * Math.cos(a), y: r * Math.sin(a), a, size: 1, color });
  }
  const petals = 54;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const out = i % 2 ? 0.86 : 0.79;
    spots.push({ x: out * Math.cos(a), y: out * Math.sin(a), a, size: 1.75, color: "petal-2" });
  }
  const leaves = COUNT - inner - petals;
  for (let i = 0; i < leaves; i++) {
    const a = ((i + 0.5) / leaves) * Math.PI * 2;
    spots.push({ x: 0.965 * Math.cos(a), y: 0.965 * Math.sin(a), a, size: 1.3, color: "leaf-2" });
  }
  return spots;
}

/** A drawn shape on a 200 x 200 field, filled evenly with points: every new point goes where there is most room. */
function fillShape(path: string, count: number): { x: number; y: number }[] {
  const ctx = document.createElement("canvas").getContext("2d");
  const points: { x: number; y: number }[] = [];
  if (!ctx) return points;
  const shape = new Path2D(path);
  let seed = 7;
  /** Small pseudo-random numbers, the same on every start, so the picture never looks unlucky. */
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const candidate = () => {
    for (;;) {
      const x = random() * 200;
      const y = random() * 200;
      if (ctx.isPointInPath(shape, x, y)) return { x, y };
    }
  };
  while (points.length < count) {
    let best = candidate();
    let bestD = -1;
    for (let k = 0; k < 14; k++) {
      const c = candidate();
      let d = Infinity;
      for (const q of points) d = Math.min(d, (q.x - c.x) ** 2 + (q.y - c.y) ** 2);
      if (d > bestD) {
        best = c;
        bestD = d;
      }
    }
    points.push(best);
  }
  return points;
}

const HEAD = "M100 5A19 19 0 0 1 100 43A19 19 0 0 1 100 5Z";
const BODY =
  "M90 50C80 51 72 48 66 42L46 20C38 11 24 22 32 32L60 70C66 79 69 88 69 99L63 184C62 197 82 199 84 187L98 134C99 130 101 130 102 134L116 187C118 199 138 197 137 184L131 99C131 88 134 79 140 70L168 32C176 22 162 11 154 20L134 42C128 48 120 51 110 50Z";
const BOWL = "M14 104H186C186 150 150 184 118 186H82C50 184 14 150 14 104Z";
const FOOD = "M26 98C24 74 42 62 58 66C62 40 92 34 104 50C116 30 148 38 148 62C168 58 180 78 174 98Z";

/** The person, arms up: ink coloured seeds, with a berry coloured heart. */
function personSpots(): Spot[] {
  const head = fillShape(HEAD, 42);
  const body = fillShape(BODY, COUNT - 42);
  return [...head, ...body].map((p, i) => {
    const heart = Math.hypot(p.x - 108, p.y - 76) < 13;
    const arm = i >= 42 && p.y < 62 && Math.abs(p.x - 100) > 30;
    const along = arm ? Math.atan2(-24, p.x < 100 ? -22 : 22) : Math.PI / 2 + (p.x - 100) * 0.006;
    return { x: (p.x - 100) / 102, y: (p.y - 102) / 102, a: along, size: 1, color: heart ? "seed-protein" : "ink" };
  });
}

/** The bowl: ink coloured seeds below, food in all colours on top. */
function bowlSpots(): Spot[] {
  const food = fillShape(FOOD, 150);
  const bowl = fillShape(BOWL, COUNT - 150);
  const mix: SpriteName[] = ["seed-carbs", "seed-protein", "seed-fiber", "seed-fat", "leaf-2"];
  return [
    ...food.map((p, i): Spot => ({ x: (p.x - 100) / 102, y: (p.y - 112) / 102, a: i * 2.4, size: 1.12, color: mix[Math.floor(p.x / 26 + p.y / 40) % mix.length] })),
    ...bowl.map((p): Spot => ({ x: (p.x - 100) / 102, y: (p.y - 112) / 102, a: ((100 - p.x) / 90) * 0.9, size: 1, color: "ink" })),
  ];
}

/** Sorts the spots of a shape by direction from the middle, so seeds take short, curved ways and do not all cross. */
function byDirection(spots: Spot[]): Spot[] {
  return [...spots].sort((p, q) => Math.atan2(p.y, p.x) - Math.atan2(q.y, q.x));
}

// ---------- the moving picture ----------

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  size: number;
  from: SpriteName; // the colour it had, fading into the one it gets
  to: SpriteName;
  fade: number;
  late: number; // seconds until it leaves for the next shape
}

export function SeedStory({ onPart }: { onPart: (part: StoryPart) => void }) {
  const colors = useColors();
  const sprites = useMemo(() => {
    const out = {} as Record<SpriteName, HTMLCanvasElement>;
    for (const c of SPRITE_COLORS) out[c] = seedSprite(colors[c]);
    return out;
  }, [colors]);
  const shapes = useMemo(() => ({ flower: byDirection(flowerSpots()), person: byDirection(personSpots()), bowl: byDirection(bowlSpots()) }), []);
  const motes = useRef<Mote[] | null>(null);
  const part = useRef<{ now: StoryPart; age: number }>({ now: "flower", age: 0 });
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const tell = useRef(onPart);
  useEffect(() => {
    tell.current = onPart;
  });

  /** Goes to a shape: every seed gets a new place and leaves one after another. */
  function go(next: StoryPart) {
    part.current = { now: next, age: 0 };
    motes.current?.forEach((m, i) => {
      m.from = m.fade > 0.5 ? m.to : m.from;
      m.to = shapes[next][i].color;
      m.fade = 0;
      m.late = (i / COUNT) * 0.5;
    });
    tell.current(next);
  }

  function draw(f: Frame) {
    const { ctx, width, height, time, dt, still } = f;
    const scale = Math.min(width, height) * 0.47;
    if (!motes.current) {
      motes.current = shapes.flower.map((s, i) => ({
        x: s.x * 0.02, y: s.y * 0.02, vx: 0, vy: 0, a: s.a - 2, va: 0, size: still ? 1 : 0, from: s.color, to: s.color, fade: 1, late: still ? 0 : 0.2 + (i % 34) * 0.016,
      }));
    }
    if (!still) {
      part.current.age += dt;
      if (part.current.age > PART_SECONDS) go(PARTS[(PARTS.indexOf(part.current.now) + 1) % PARTS.length]);
    }
    const now = part.current.now;
    const spots = shapes[now];
    const spin = now === "flower" && !still ? time * 0.05 : 0;
    const unit = scale * 0.092; // the length of a normal seed

    motes.current.forEach((m, i) => {
      const s = spots[i];
      m.late -= dt;
      const tx = s.x * Math.cos(spin) - s.y * Math.sin(spin);
      const ty = s.x * Math.sin(spin) + s.y * Math.cos(spin);
      if (still) {
        Object.assign(m, { x: tx, y: ty, a: s.a, size: s.size, fade: 1 });
      } else if (m.late <= 0) {
        let wantX = tx;
        let wantY = ty + Math.sin(time * 1.3 + i * 0.6) * 0.004;
        const p = pointer.current;
        if (p) {
          const dx = m.x - p.x;
          const dy = m.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < 0.34) {
            const f = (1 - d / 0.34) ** 2 * 0.24;
            wantX += (dx / d) * f;
            wantY += (dy / d) * f;
          }
        }
        // a little swirl on the way: the spring pulls to the place, the turn makes the path a curve
        const turn = 0.5 * Math.min(Math.hypot(wantX - m.x, wantY - m.y), 1);
        m.vx += -(wantY - m.y) * turn * 60 * dt;
        m.vy += (wantX - m.x) * turn * 60 * dt;
        [m.x, m.vx] = springStep(m.x, m.vx, wantX, dt, 42, 9.5);
        [m.y, m.vy] = springStep(m.y, m.vy, wantY, dt, 42, 9.5);
        [m.a, m.va] = springStep(m.a, m.va, m.a + shortTurn(m.a, s.a + spin), dt, 40, 10);
        m.size += (s.size - m.size) * Math.min(dt * 5, 1);
        m.fade = Math.min(m.fade + dt * 1.6, 1);
      }
      placeAt(f, width / 2 + m.x * scale, height / 2 + m.y * scale, m.a);
      ctx.globalAlpha = 1;
      if (m.fade < 1) {
        stamp(ctx, sprites[m.from], unit * m.size);
        ctx.globalAlpha = m.fade;
      }
      stamp(ctx, sprites[m.to], unit * m.size);
    });
    return part.current.age > 2.6 && pointer.current === null; // standing in its shape: calm until the next one
  }

  const { canvasRef } = useCanvas(draw);

  /** Finger or mouse, in the units of the shapes. */
  function follow(e: PointerEvent<HTMLCanvasElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const scale = Math.min(box.width, box.height) * 0.47;
    pointer.current = { x: (e.clientX - box.left - box.width / 2) / scale, y: (e.clientY - box.top - box.height / 2) / scale };
  }

  return (
    <canvas
      ref={canvasRef}
      className="seed-story"
      aria-hidden="true"
      onPointerMove={follow}
      onPointerDown={follow}
      onPointerLeave={() => (pointer.current = null)}
      onPointerCancel={() => (pointer.current = null)}
      onClick={() => go(PARTS[(PARTS.indexOf(part.current.now) + 1) % PARTS.length])}
    />
  );
}
