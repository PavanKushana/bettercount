/**
 * draw.ts - the small drawings the moving pictures are made of: a seed, a petal and a leaf.
 * A seed is drawn once per colour on a hidden canvas (a "sprite") and then stamped hundreds of times: that is fast.
 */
import { shade } from "./colors";

/** The outline of a seed lying on its side, pointing right. Length 1, centred on 0, 0. */
export function seedOutline(ctx: CanvasRenderingContext2D, length: number, width: number): void {
  ctx.beginPath();
  ctx.moveTo(-length * 0.5, 0);
  ctx.bezierCurveTo(-length * 0.42, -width * 0.5, length * 0.18, -width * 0.62, length * 0.5, 0);
  ctx.bezierCurveTo(length * 0.18, width * 0.62, -length * 0.42, width * 0.5, -length * 0.5, 0);
  ctx.closePath();
}

/** Seeds are about 1.45 times as long as they are wide. */
export const SEED_RATIO = 0.69;

const SPRITE_LENGTH = 72; // pixels, enough for the biggest seed on a sharp screen

/** A seed in one colour: a darker edge, the body, and a spot of light. */
export function seedSprite(color: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = SPRITE_LENGTH + 4;
  canvas.height = SPRITE_LENGTH * SEED_RATIO + 4;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const length = SPRITE_LENGTH;
  const width = length * SEED_RATIO;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  seedOutline(ctx, length, width);
  ctx.fillStyle = shade(color, -0.3);
  ctx.fill();
  ctx.translate(-length * 0.03, -width * 0.06);
  seedOutline(ctx, length * 0.84, width * 0.78);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.translate(-length * 0.04, -width * 0.13);
  seedOutline(ctx, length * 0.44, width * 0.26);
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = shade(color, 0.48);
  ctx.fill();
  return canvas;
}

/** A round dot in one colour, for the free places. */
export function dotSprite(color: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(8, 8, 7.5, 0, 7);
  ctx.fill();
  return canvas;
}

/** Stamps a sprite at the current place, with this length. */
export function stamp(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, length: number): void {
  const scale = length / SPRITE_LENGTH;
  ctx.drawImage(sprite, (-sprite.width / 2) * scale, (-sprite.height / 2) * scale, sprite.width * scale, sprite.height * scale);
}

/** A round petal growing to the right from 0, 0. */
export function petalOutline(ctx: CanvasRenderingContext2D, length: number, width: number): void {
  ctx.beginPath();
  ctx.moveTo(0, -width * 0.24);
  ctx.bezierCurveTo(length * 0.32, -width * 0.64, length * 0.82, -width * 0.6, length, 0);
  ctx.bezierCurveTo(length * 0.82, width * 0.6, length * 0.32, width * 0.64, 0, width * 0.24);
  ctx.closePath();
}

/** A pointed leaf growing to the right from 0, 0. */
export function leafOutline(ctx: CanvasRenderingContext2D, length: number, width: number): void {
  ctx.beginPath();
  ctx.moveTo(0, -width * 0.3);
  ctx.bezierCurveTo(length * 0.3, -width * 0.62, length * 0.64, -width * 0.46, length, 0);
  ctx.bezierCurveTo(length * 0.64, width * 0.46, length * 0.3, width * 0.62, 0, width * 0.3);
  ctx.closePath();
}
