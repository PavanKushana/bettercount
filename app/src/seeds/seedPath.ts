/**
 * seedPath.ts - a seed of the golden spiral as SVG path text, for pictures that do not move much.
 */
import { seedAngle, seedRadius } from "./golden";

/** Seed number i, pointing outwards, in a spiral around cx, cy. `radius` is the edge of the disc it belongs to. */
export function seedPath(i: number, spacing: number, cx: number, cy: number, radius: number): string {
  const r = seedRadius(i, spacing);
  const a = seedAngle(i) - Math.PI / 2;
  const grown = 0.86 + 0.14 * Math.min(r / radius, 1);
  const len = spacing * 1.9 * grown;
  const wid = len * 0.68;
  /** A point of the seed's own outline, turned and moved to its place. */
  const at = (x: number, y: number) => {
    const px = cx + r * Math.cos(a) + x * len * Math.cos(a) - y * wid * Math.sin(a);
    const py = cy + r * Math.sin(a) + x * len * Math.sin(a) + y * wid * Math.cos(a);
    return `${px.toFixed(1)} ${py.toFixed(1)}`;
  };
  return `M${at(-0.5, 0)}C${at(-0.42, -0.5)} ${at(0.18, -0.62)} ${at(0.5, 0)}C${at(0.18, 0.62)} ${at(-0.42, 0.5)} ${at(-0.5, 0)}Z`;
}
