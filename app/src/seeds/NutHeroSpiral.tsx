/**
 * NutHeroSpiral.tsx - nuts and seeds in a golden spiral. The picture on the way into that screen.
 */
import { seedAngle, seedRadius, spacingFor } from "./golden";
import { nutLayers } from "./nutDrawings";

const KINDS = ["almond", "chia", "cashew", "pumpkin", "sunflower", "walnut", "pistachio", "hazelnut", "flax", "peanut", "sesame", "pecan", "hemp"];
const COUNT = 34;
const spacing = spacingFor(COUNT, 112);

/** Every piece as SVG text: placed, turned so its tip points outwards, and sized to fit. Fixed drawings, no user text. */
const PIECES = Array.from({ length: COUNT }, (_, i) => {
  const r = seedRadius(i, spacing);
  const a = seedAngle(i);
  const size = (spacing * 1.72) / 100;
  const x = 125 + r * Math.cos(a);
  const y = 125 + r * Math.sin(a);
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((a * 180) / Math.PI + 90).toFixed(1)}) scale(${size.toFixed(3)}) translate(-50 -50)">${nutLayers(KINDS[i % KINDS.length])}</g>`;
}).join("");

export function NutHeroSpiral() {
  return <svg className="nut-hero-spiral" viewBox="0 0 250 250" aria-hidden="true" dangerouslySetInnerHTML={{ __html: PIECES }} />;
}
