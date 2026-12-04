/**
 * touch.ts - what fingers, mouse and keyboard do on the stage:
 *  - tap a slice (it wobbles and tells its food), tap twice (jump), stroke along the body, pat the head
 *  - spin the body or the carousel, pull a hand, pull the head (for your height)
 * A finger that starts on the body plays with it. Next to the body it scrolls the page as usual.
 */
import { clamp, lerp, norm } from "./maths";
import { FILL, FILL_OF, SHOULDER, SLICES, SLOTS, type Side } from "./skeleton";
import type { World } from "./world";

type Mode = "none" | "wait" | "spin" | "stroke" | "arm" | "head";

export interface Touch {
  mode: Mode;
  finger: boolean; // the last touch was a real finger (only then a phone buzzes)
  x: number;
  y: number;
  freshAt: number; // when the pointer moved last, in seconds
  lean: number; // the body leans after a pulled hand
  detach(): void;
}

interface Drag {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  startTime: number;
  lastTime: number;
  moved: number;
  slot: number;
  side: Side;
}

const TAP_PIXELS = 8;
const TAP_MS = 300;
const TWICE_MS = 330;
const SPIN = 0.0125; // turn per pixel
const CAROUSEL = 0.0062;

export function attachTouch(world: World, canvas: HTMLCanvasElement): Touch {
  const touch: Touch = { mode: "none", finger: false, x: 0, y: 0, freshAt: -99, lean: 0, detach };
  let drag: Drag | null = null;
  let lastTap = 0;

  const local = (e: { clientX: number; clientY: number }) => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top] as const;
  };
  const note = (x: number, y: number) => {
    touch.x = x;
    touch.y = y;
    touch.freshAt = performance.now() / 1000;
    world.wake();
  };
  const playable = () => world.scene !== "none" && world.scene !== "week";

  function onTouchStart(e: TouchEvent) {
    if (!playable() || e.touches.length > 1) return;
    const [x, y] = local(e.touches[0]);
    if (world.nearest(x, y, 30) >= 0 && e.cancelable) e.preventDefault(); // this finger plays, it does not scroll
  }

  function onDown(e: PointerEvent) {
    if (world.scene === "none" || drag) return;
    const [x, y] = local(e);
    touch.finger = e.pointerType === "touch";
    note(x, y);
    const slot = playable() ? world.nearest(x, y, touch.finger ? 30 : 20) : -1;
    const now = performance.now();
    drag = { id: e.pointerId, x, y, startX: x, startY: y, startTime: now, lastTime: now, moved: 0, slot, side: 1 };
    touch.mode = "wait";
    canvas.setPointerCapture?.(e.pointerId);
    if (slot >= 0) {
      world.setHover(slot);
      world.buzz(4);
    }
  }

  /** The finger has moved far enough: what does it want? */
  function decide(d: Drag, x: number, y: number) {
    const slot = d.slot >= 0 ? SLOTS[d.slot] : null;
    const sideways = Math.abs(x - d.startX) > Math.abs(y - d.startY) * 0.8;
    if (!playable() || !slot) touch.mode = "spin";
    else if (slot.limb === "arm" && slot.y > 0.5) {
      touch.mode = "arm";
      d.side = slot.side as Side;
    } else if (slot.limb === "head" && world.scene === "height") {
      touch.mode = "head";
      world.setHover(-1);
    } else touch.mode = sideways ? "spin" : "stroke";
  }

  function onMove(e: PointerEvent) {
    if (world.scene === "none") return;
    const [x, y] = local(e);
    if (!drag || drag.id !== e.pointerId) {
      if (e.pointerType !== "mouse") return;
      note(x, y);
      if (playable()) world.setHover(world.nearest(x, y, 14));
      return;
    }
    note(x, y);
    const d = drag;
    const dx = x - d.x;
    const now = performance.now();
    const dt = Math.max(0.004, (now - d.lastTime) / 1000);
    d.lastTime = now;
    d.moved = Math.max(d.moved, Math.hypot(x - d.startX, y - d.startY));
    if (touch.mode === "wait" && d.moved > 7) decide(d, x, y);
    if (touch.mode !== "wait" && world.scene !== "week") world.played(); // spinning, stroking or pulling: it is playtime
    if (touch.mode === "spin") spin(dx, dt, x, y);
    else if (touch.mode === "stroke") stroke(x, y);
    else if (touch.mode === "arm") pullArm(d.side, x, y);
    else if (touch.mode === "head") world.handlers.pull?.((d.y - y) / world.camera.pixelsPerHeight(world.camera.dist));
    d.x = x;
    d.y = y;
  }

  function spin(dx: number, dt: number, x: number, y: number) {
    if (world.scene === "week") {
      world.carousel += dx * CAROUSEL;
      world.carouselSpeed = lerp(world.carouselSpeed, (dx * CAROUSEL) / dt, 0.35);
      return;
    }
    world.fig.yaw += dx * SPIN;
    world.fig.spin = lerp(world.fig.spin, (dx * SPIN) / dt, 0.4);
    world.setHover(world.nearest(x, y, 26));
  }

  function stroke(x: number, y: number) {
    const slot = world.nearest(x, y, 40);
    world.setHover(slot);
    world.fig.patted = slot >= 0 && SLOTS[slot].limb === "head";
  }

  function pullArm(side: Side, x: number, y: number) {
    const turned = world.fig.turnAt(SHOULDER);
    const p = world.camera.unproject(x, y, 0.06);
    world.fig.arm(side).pull = [p[0] * Math.cos(turned) - p[2] * Math.sin(turned), p[1], p[0] * Math.sin(turned) + p[2] * Math.cos(turned)];
    touch.lean = clamp((p[0] - side * 0.3) * 0.12, -0.05, 0.05);
    world.setHover(-1);
  }

  function onUp(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag;
    const mode = touch.mode;
    drag = null;
    touch.mode = "none";
    touch.lean = 0;
    world.fig.patted = false;
    world.wake();
    if (mode === "arm") {
      world.fig.letGo(d.side);
      world.buzz(10);
      world.handlers.did?.("pull");
    }
    if (mode === "spin" && d.moved > 50) world.handlers.did?.("spin");
    if (e.type === "pointerup" && d.moved < TAP_PIXELS && performance.now() - d.startTime < TAP_MS) tap(d);
    // after a tap the label stays a moment, so it can be read
    if (e.pointerType !== "mouse") window.setTimeout(() => !drag && world.setHover(-1), d.moved < TAP_PIXELS ? 1600 : 250);
  }

  function tap(d: Drag) {
    if (world.scene === "week") {
      const day = world.dayAt(d.x);
      if (day < 0) return;
      if (day === world.picked) world.handlers.open?.(day);
      else world.turnTo(day);
      return;
    }
    const twice = performance.now() - lastTap < TWICE_MS;
    lastTap = performance.now();
    if (twice && d.slot >= 0) jump();
    else press(d.slot, d.x);
  }

  function jump() {
    world.played();
    if (!world.still) world.fig.jump(1);
    world.buzz(14);
    world.handlers.did?.("jump");
    world.wake();
  }

  /** A tap on a slice: it gives way, away from the finger. */
  function press(slot: number, x: number) {
    if (slot >= 0) {
      const side = clamp((world.onScreen(slot)[0] - x) / 30, -1, 1);
      if (!world.still) world.fig.poke(world.fig.parts[slot].p, norm([side * 0.7, 0.1, -1]), 1.15);
      world.played();
      world.buzz(8);
      world.handlers.did?.("tap");
    }
    world.handlers.tap?.(slot);
  }

  function onLeave(e: PointerEvent) {
    if (!drag && e.pointerType === "mouse") world.setHover(-1);
  }

  /** The figure also looks at a mouse outside its stage. */
  function onWindowMove(e: PointerEvent) {
    if (e.pointerType !== "mouse" || drag || world.still || world.scene === "none") return;
    const [x, y] = local(e);
    note(x, y);
  }

  function onKey(e: KeyboardEvent) {
    const week = world.scene === "week";
    const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const climb = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (turn !== undefined) {
      if (week) world.turnTo((world.picked + turn + 7) % 7);
      else world.fig.spin += turn * 4;
      world.wake();
    } else if (climb !== undefined && !week) {
      const n = world.hover < 0 ? (climb > 0 ? 0 : SLICES - 1) : clamp(FILL_OF[world.hover] + climb, 0, SLICES - 1);
      world.setHover(FILL[n]);
    } else if (e.key === "Enter" && !week && world.hover >= 0) press(world.hover, world.onScreen(world.hover)[0]);
    else if (e.key === "Enter" && week) world.handlers.open?.(world.picked);
    else if (e.key === " ") {
      if (week) world.wave();
      else jump();
    } else return;
    e.preventDefault();
  }
  const onBlur = () => world.setHover(-1);

  canvas.addEventListener("touchstart", onTouchStart, { passive: false });
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("keydown", onKey);
  canvas.addEventListener("blur", onBlur);
  window.addEventListener("pointermove", onWindowMove, { passive: true });

  function detach() {
    canvas.removeEventListener("touchstart", onTouchStart);
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("pointermove", onMove);
    canvas.removeEventListener("pointerup", onUp);
    canvas.removeEventListener("pointercancel", onUp);
    canvas.removeEventListener("pointerleave", onLeave);
    canvas.removeEventListener("keydown", onKey);
    canvas.removeEventListener("blur", onBlur);
    window.removeEventListener("pointermove", onWindowMove);
  }
  return touch;
}
