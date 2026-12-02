/**
 * DayFlower.tsx - the day as a flower, drawn on a canvas.
 *
 *   seeds   one for every 10 kcal you ate. They are born in the middle and push the others outwards, like in a real
 *           sunflower. The small dots are the places that are still free today.
 *   petals  grow with protein, leaves grow with fibre. The ring of dots is where they are full grown.
 *
 * It can be touched: seeds move aside for a finger, dragging spins the head (and twists the spiral),
 * a tap on a seed picks the food it came from. The numbers stand next to it on the screen, so nothing depends on the picture.
 */
import { useMemo, useRef, type PointerEvent } from "react";
import { useColors } from "./colors";
import { dotSprite, leafOutline, petalOutline, seedSprite, stamp } from "./draw";
import { seedAngle, seedRadius, shortTurn, spacingFor } from "./golden";
import { SEED_KINDS, type PlacedSeed, type SeedKind } from "./mix";
import { placeAt, springStep, useCanvas, type Frame } from "./useCanvas";

/** One seed on its way to its place. */
interface Body {
  key: string;
  kind: SeedKind;
  entryId: string;
  place: number;
  wait: number; // seconds until it is born
  leaving: boolean;
  r: number; // where it is: how far out, and in which direction
  vr: number;
  a: number;
  va: number;
  size: number; // 0 = not there yet, 1 = full size
  vs: number;
  x: number; // pushed aside by a finger or a wave
  vx: number;
  y: number;
  vy: number;
  alpha: number;
}

/** A ring that runs through the seeds after a tap or a new food. */
interface Wave {
  x: number;
  y: number;
  age: number;
  strength: number;
}

interface World {
  seeds: PlacedSeed[] | null; // the list the bodies were made from
  bodies: Map<string, Body>;
  spacing: number;
  petals: number;
  petalsSpeed: number;
  leaves: number;
  leavesSpeed: number;
  spin: number;
  spinSpeed: number;
  twist: number;
  twistSpeed: number;
  waves: Wave[];
  pointer: { x: number; y: number } | null; // from the middle of the flower
  drag: { angle: number; time: number; moved: number; x: number; y: number } | null;
}

const PETALS = 21; // a Fibonacci number, like real flowers
const DRIFT = 0.014; // the head turns very slowly by itself (radians a second)
const PUSH_RANGE = 46;
const PUSH = 15;
const TAP_RANGE = 20; // how close a tap must be to a seed

interface Props {
  seeds: PlacedSeed[];
  targetSeeds: number; // how many seeds today's calories are
  protein: number; // share of the goal, 0 to 1 and more
  fiber: number;
  label: string; // the whole picture in words
  focus: string | null; // the picked food (log entry id)
  onPick: (entryId: string | null) => void;
}

export function DayFlower({ seeds, targetSeeds, protein, fiber, label, focus, onPick }: Props) {
  const colors = useColors();
  const sprites = useMemo(() => {
    const out = {} as Record<SeedKind, HTMLCanvasElement>;
    for (const k of SEED_KINDS) out[k] = seedSprite(colors[`seed-${k}`]);
    return out;
  }, [colors]);
  const socket = useMemo(() => dotSprite(colors.socket), [colors]);
  const world = useRef<World>({
    seeds: null, bodies: new Map(), spacing: 0, petals: 0, petalsSpeed: 0, leaves: 0, leavesSpeed: 0,
    spin: -Math.PI / 2, spinSpeed: 0, twist: 0, twistSpeed: 0, waves: [], pointer: null, drag: null,
  });

  /** Brings the bodies in line with a new list of seeds: new ones are born, missing ones leave, the rest travels. */
  function sync(w: World) {
    if (w.seeds === seeds) return;
    const first = w.seeds === null;
    w.seeds = seeds;
    const alive = new Set<string>();
    let born = 0;
    for (const s of seeds) {
      alive.add(s.key);
      const body = w.bodies.get(s.key);
      if (body) {
        Object.assign(body, { place: s.place, kind: s.kind, entryId: s.entryId, leaving: false });
      } else {
        w.bodies.set(s.key, {
          key: s.key, kind: s.kind, entryId: s.entryId, place: s.place, wait: first ? 0.15 + s.place * 0.004 : born * 0.012, leaving: false,
          r: 0, vr: 0, a: seedAngle(s.place) - 1.2, va: 0, size: 0, vs: 0, x: 0, vx: 0, y: 0, vy: 0, alpha: 1,
        });
        born += 1;
      }
    }
    for (const [key, body] of w.bodies) if (!alive.has(key)) body.leaving = true;
    if (!first && born > 0) w.waves.push({ x: 0, y: 0, age: -0.1, strength: 7 });
  }

  function draw(f: Frame) {
    const { ctx, width, height, time, dt, still } = f;
    const w = world.current;
    sync(w);
    let calm = w.pointer === null && w.drag === null && Math.abs(w.spinSpeed) < 0.06; // nothing but breathing
    const cx = width / 2;
    const cy = height / 2;
    const size = Math.min(width, height);
    const R = size * 0.392; // the disc
    const L = size * 0.094; // a full grown petal
    const last = seeds.length ? seeds[seeds.length - 1].place : -1;
    const places = Math.max(targetSeeds, last + 1, 1);
    const wantSpacing = spacingFor(places, R - 6);
    if (still || w.spacing === 0) w.spacing = wantSpacing;
    else w.spacing += (wantSpacing - w.spacing) * Math.min(dt * 5, 1);

    const wantPetals = Math.min(protein, 1) * (protein >= 1 ? 1.05 : 1);
    const wantLeaves = Math.min(fiber, 1) * (fiber >= 1 ? 1.05 : 1);
    if (still) {
      w.petals = wantPetals;
      w.leaves = wantLeaves;
    } else {
      [w.petals, w.petalsSpeed] = springStep(w.petals, w.petalsSpeed, wantPetals, dt, 38, 7);
      [w.leaves, w.leavesSpeed] = springStep(w.leaves, w.leavesSpeed, wantLeaves, dt, 34, 7);
      if (Math.abs(w.petalsSpeed) + Math.abs(w.leavesSpeed) > 0.01 || w.waves.length > 0) calm = false;
      // spinning: after the finger lets go it runs out, and the spiral twists as long as it is fast
      if (!w.drag) {
        w.spin += (w.spinSpeed + DRIFT) * dt;
        w.spinSpeed *= Math.exp(-dt * 1.5);
      }
      const wantTwist = Math.max(-0.006, Math.min(0.006, w.spinSpeed * 0.0011));
      [w.twist, w.twistSpeed] = springStep(w.twist, w.twistSpeed, wantTwist, dt, 60, 9);
      for (const wave of w.waves) wave.age += dt;
      w.waves = w.waves.filter((wave) => wave.age < 2.2);
    }

    ctx.translate(cx, cy);
    const p = w.pointer;
    const pAngle = p ? Math.atan2(p.y, p.x) : 0;
    const nearRim = p ? Math.exp(-(((Math.hypot(p.x, p.y) - R) / (size * 0.16)) ** 2)) : 0;

    /** A petal or leaf leans a little towards the finger, and sways when nobody is there. */
    const lean = (angle: number, i: number) => {
      if (still) return 0;
      const sway = Math.sin(time * 0.8 + i * 1.9) * 0.014;
      if (!p) return sway;
      const diff = shortTurn(angle, pAngle);
      return sway + diff * 0.28 * Math.exp(-((diff / 0.5) ** 2)) * nearRim;
    };
    const step = (Math.PI * 2) / PETALS;
    const tuck = 10; // how far petals start under the disc
    const base = w.spin * 0.25; // petals turn along, but slower than the seeds

    // where they are full grown: a ring of dots, as long as there is something to reach
    ctx.fillStyle = colors["goal-dot"];
    for (let i = 0; i < PETALS * 2; i++) {
      const goal = i % 2 === 0 ? w.petals : w.leaves;
      if (goal > 0.97) continue;
      const a = base + (i * step) / 2;
      const r = R + L * (i % 2 === 0 ? 0.98 : 1.08);
      ctx.beginPath();
      ctx.arc(r * Math.cos(a), r * Math.sin(a), size * 0.0042, 0, 7);
      ctx.fill();
    }

    // leaves (fibre) behind the petals (protein). One gradient serves all of them: it turns along with each one
    if (w.leaves > 0.005) {
      const fill = ctx.createLinearGradient(0, 0, tuck + L, 0);
      fill.addColorStop(0, colors["leaf-1"]);
      fill.addColorStop(1, colors["leaf-2"]);
      ctx.fillStyle = fill;
      for (let i = 0; i < PETALS; i++) {
        const angle = base + (i + 0.5) * step;
        const turned = angle + lean(angle, i + 40);
        placeAt(f, cx + (R - tuck) * Math.cos(turned), cy + (R - tuck) * Math.sin(turned), turned);
        leafOutline(ctx, tuck + L * 1.08 * w.leaves, R * step * 0.84);
        ctx.fill();
      }
    }
    if (w.petals > 0.005) {
      const length = tuck + L * 0.98 * w.petals;
      const fill = ctx.createLinearGradient(0, 0, tuck + L, 0);
      fill.addColorStop(0, colors["petal-1"]);
      fill.addColorStop(1, colors["petal-2"]);
      ctx.fillStyle = fill;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
      ctx.lineWidth = 1.2;
      ctx.lineCap = "round";
      for (let i = 0; i < PETALS; i++) {
        const angle = base + i * step;
        const turned = angle + lean(angle, i);
        placeAt(f, cx + (R - tuck) * Math.cos(turned), cy + (R - tuck) * Math.sin(turned), turned);
        petalOutline(ctx, length, R * step * 0.98);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(tuck * 0.8, 0);
        ctx.lineTo(Math.max(length * 0.82, tuck), 0);
        ctx.stroke();
      }
    }
    placeAt(f, cx, cy, 0);

    // the disc
    const disc = ctx.createRadialGradient(0, 0, R * 0.08, 0, 0, R);
    disc.addColorStop(0, colors["disc-1"]);
    disc.addColorStop(0.72, colors["disc-2"]);
    disc.addColorStop(1, colors["disc-3"]);
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, 7);
    ctx.fillStyle = disc;
    ctx.fill();
    ctx.strokeStyle = colors["disc-ring"];
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // the free places
    const dot = Math.max(1.2, w.spacing * 0.19);
    for (let i = last + 1; i < places; i++) {
      const r = seedRadius(i, w.spacing);
      const a = seedAngle(i, w.twist) + w.spin;
      ctx.drawImage(socket, r * Math.cos(a) - dot, r * Math.sin(a) - dot, dot * 2, dot * 2);
    }

    // the seeds
    for (const b of w.bodies.values()) {
      if (b.wait > 0 && !still) {
        b.wait -= dt;
        calm = false;
        continue;
      }
      const wantR = seedRadius(b.place, w.spacing);
      const wantA = seedAngle(b.place);
      const wantAlpha = focus !== null && b.entryId !== focus ? 0.15 : 1;
      if (still) {
        if (b.leaving) {
          w.bodies.delete(b.key);
          continue;
        }
        Object.assign(b, { r: wantR, a: wantA, size: 1, x: 0, y: 0, alpha: wantAlpha });
      } else {
        [b.size, b.vs] = springStep(b.size, b.vs, b.leaving ? 0 : 1, dt, 90, 15);
        if (b.leaving && b.size < 0.04) {
          w.bodies.delete(b.key);
          continue;
        }
        [b.r, b.vr] = springStep(b.r, b.vr, wantR, dt, 70, 13);
        [b.a, b.va] = springStep(b.a, b.va, b.a + shortTurn(b.a, wantA), dt, 70, 13);
        b.alpha += (wantAlpha - b.alpha) * Math.min(dt * 9, 1);
        if (calm && Math.abs(b.vr) + Math.abs(b.va) * b.r + Math.abs(b.vs) + Math.abs(wantAlpha - b.alpha) > 0.6) calm = false;
      }
      const angle = b.a + b.place * w.twist + w.spin;
      const breathe = still ? 0 : Math.sin(time * 1.1 - b.r * 0.045) * 0.9;
      const hx = (b.r + breathe) * Math.cos(angle);
      const hy = (b.r + breathe) * Math.sin(angle);

      let pushX = 0;
      let pushY = 0;
      let swell = 0;
      if (p) {
        const dx = hx - p.x;
        const dy = hy - p.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < PUSH_RANGE) {
          const f = (1 - d / PUSH_RANGE) ** 2 * PUSH;
          pushX += (dx / d) * f;
          pushY += (dy / d) * f;
        }
      }
      for (const wave of w.waves) {
        if (wave.age < 0) continue;
        const dx = hx - wave.x;
        const dy = hy - wave.y;
        const d = Math.hypot(dx, dy) || 1;
        const front = Math.exp(-(((d - wave.age * 210) / 26) ** 2)) * Math.exp(-wave.age * 1.5) * wave.strength;
        pushX += (dx / d) * front;
        pushY += (dy / d) * front;
        swell += front * 0.02;
      }
      if (!still) {
        [b.x, b.vx] = springStep(b.x, b.vx, pushX, dt, 210, 16);
        [b.y, b.vy] = springStep(b.y, b.vy, pushY, dt, 210, 16);
      }

      const grown = 0.82 + 0.18 * Math.min(b.r / R, 1);
      const picked = focus !== null && b.entryId === focus ? 1.12 : 1;
      const length = w.spacing * 2.02 * grown * Math.max(b.size, 0) * picked * (1 + swell);
      if (length < 0.5) continue;
      ctx.globalAlpha = b.alpha;
      placeAt(f, cx + hx + b.x, cy + hy + b.y, angle + b.x * 0.012);
      stamp(ctx, sprites[b.kind], length);
    }
    ctx.globalAlpha = 1;
    placeAt(f, cx, cy, 0);

    // more than today's calories: the line shows where the day was full
    if (seeds.length > targetSeeds) {
      ctx.beginPath();
      ctx.arc(0, 0, seedRadius(targetSeeds, w.spacing), 0, 7);
      ctx.setLineDash([2, 7]);
      ctx.lineCap = "round";
      ctx.lineWidth = 6;
      ctx.strokeStyle = colors["disc-3"];
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = colors.pollen;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    return calm;
  }

  const { canvasRef, redraw } = useCanvas(draw);

  /** Where a finger or mouse is, from the middle of the flower. */
  function place(e: PointerEvent<HTMLCanvasElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2 };
  }

  function onDown(e: PointerEvent<HTMLCanvasElement>) {
    const at = place(e);
    world.current.pointer = at;
    world.current.drag = { angle: Math.atan2(at.y, at.x), time: e.timeStamp, moved: 0, x: at.x, y: at.y };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    redraw();
  }

  function onMove(e: PointerEvent<HTMLCanvasElement>) {
    const w = world.current;
    const at = place(e);
    w.pointer = at;
    if (w.drag) {
      const angle = Math.atan2(at.y, at.x);
      w.drag.moved += Math.hypot(at.x - w.drag.x, at.y - w.drag.y);
      const turn = shortTurn(w.drag.angle, angle);
      const seconds = Math.max((e.timeStamp - w.drag.time) / 1000, 0.008);
      // only a real drag away from the middle spins the head
      if (w.drag.moved > 8 && Math.hypot(at.x, at.y) > 24) {
        w.spin += turn;
        w.spinSpeed = w.spinSpeed * 0.6 + Math.max(-9, Math.min(9, turn / seconds)) * 0.4;
      }
      Object.assign(w.drag, { angle, time: e.timeStamp, x: at.x, y: at.y });
    }
    redraw();
  }

  /** A short tap picks the closest seed's food; a tap next to the seeds lets go again. */
  function onUp(e: PointerEvent<HTMLCanvasElement>) {
    const w = world.current;
    const at = place(e);
    const tap = w.drag !== null && w.drag.moved < 8;
    w.drag = null;
    if (e.pointerType !== "mouse") w.pointer = null;
    if (!tap) return;
    let best: Body | null = null;
    let bestD = TAP_RANGE;
    for (const b of w.bodies.values()) {
      if (b.leaving) continue;
      const angle = b.a + b.place * w.twist + w.spin;
      const d = Math.hypot(b.r * Math.cos(angle) + b.x - at.x, b.r * Math.sin(angle) + b.y - at.y);
      if (d < bestD) {
        best = b;
        bestD = d;
      }
    }
    w.waves.push({ x: at.x, y: at.y, age: 0, strength: 9 });
    onPick(best && best.entryId !== focus ? best.entryId : null);
    redraw();
  }

  function onLeave() {
    world.current.pointer = null;
    world.current.drag = null;
  }

  return (
    <canvas
      ref={canvasRef}
      className="day-flower"
      role="img"
      aria-label={label}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onLeave}
      onPointerLeave={onLeave}
    />
  );
}
