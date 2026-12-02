/**
 * useCanvas.ts - a drawing area for flat moving pictures (the plate rulers, the nuts on their plate).
 *
 * It takes care of what all of them need: sharp on every screen, redrawn at the screen's speed while something moves,
 * asleep while nothing moves or nobody can see it (saves battery), and standing still when the person asked for
 * "reduce motion".
 * Asleep really means no frames at all: a slow trickle of frames made Edge stop for half a second every two seconds.
 */
import { useCallback, useEffect, useRef } from "react";
import { motionAllowed } from "../lib/motion";

export interface Frame {
  ctx: CanvasRenderingContext2D;
  width: number; // in CSS pixels
  height: number;
  time: number; // seconds
  dt: number; // seconds since the last frame, never more than 1/20
  still: boolean; // reduce motion: draw the final picture, no movement
  dpr: number; // screen pixels per CSS pixel, for placeAt
}

const MAX_DPR = 2.5; // sharper than this costs a lot and nobody sees it

/** Moves the pen to a place with a direction, without saving and restoring: much faster for hundreds of stamps. */
export function placeAt(f: Frame, x: number, y: number, angle: number): void {
  const c = Math.cos(angle) * f.dpr;
  const s = Math.sin(angle) * f.dpr;
  f.ctx.setTransform(c, s, -s, c, x * f.dpr, y * f.dpr);
}

/**
 * Returns the ref for the canvas and a function that asks for a new picture right now.
 * `draw` is called again and again while the canvas is on screen and something moves; with "reduce motion" only when asked.
 * It returns true when everything has come to rest: then it sleeps until it is asked again (new data, a finger, a new size).
 */
export function useCanvas(draw: (f: Frame) => boolean | void) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  const askRef = useRef<() => void>(() => {});

  useEffect(() => {
    drawRef.current = draw; // always the newest one, so it sees the newest data
    askRef.current();
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = !motionAllowed();
    let width = 0;
    let height = 0;
    let dpr = 1;
    let frame = 0;
    let last = performance.now();
    let onScreen = true;

    const paint = (now: number) => {
      frame = 0;
      const dt = Math.min(Math.max((now - last) / 1000, 0), 0.05);
      last = now;
      let calm: boolean | void = false;
      if (width > 0 && height > 0) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, width, height);
        calm = drawRef.current({ ctx, width, height, time: now / 1000, dt, still, dpr });
      }
      if (!still && !calm) ask();
    };
    /** Asks for the next frame, if anybody can see it. */
    const ask = () => {
      if (!frame && onScreen && !document.hidden) frame = requestAnimationFrame(paint);
    };
    askRef.current = ask;

    const resize = () => {
      const box = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ask();
    };
    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    const seen = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      ask();
    });
    seen.observe(canvas);
    document.addEventListener("visibilitychange", ask);
    document.fonts?.addEventListener("loadingdone", ask); // text drawn before the font was there
    resize();

    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", ask);
      document.fonts?.removeEventListener("loadingdone", ask);
      askRef.current = () => {};
    };
  }, []);

  const redraw = useCallback(() => askRef.current(), []);
  return { canvasRef, redraw };
}

/**
 * One step of a soft spring: returns the new value and speed. Stiffness says how fast, damping how little it swings.
 * Two half steps keep it calm when a phone drops frames.
 */
export function springStep(value: number, speed: number, target: number, dt: number, stiffness = 120, damping = 17): [number, number] {
  const h = dt / 2;
  for (let i = 0; i < 2; i++) {
    speed += (stiffness * (target - value) - damping * speed) * h;
    value += speed * h;
  }
  return [value, speed];
}
