/**
 * make-icons.mjs - draws the app icon (the flower: seeds, petals and leaves, on pistachio)
 * and saves it in every size the phone needs.
 *
 * Run from the app folder:  npm run icons
 * It writes public/icons/: icon.svg (browser tab), icon-192.png and icon-512.png (home screen),
 * icon-maskable-512.png (Android shapes it into a circle or squircle, so the picture sits inside the safe zone),
 * apple-touch-icon.png (iPhone home screen, no transparency).
 * The PNGs are made by opening the SVG in Microsoft Edge (already on Windows) through Playwright
 * and taking a screenshot, so no extra image tool is needed.
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

// the same colours as src/styles/tokens.css
const PAGE = "#e6eed3";
const DISC = "#260f2f";
const PETAL = "#d02c74";
const PETAL_LINE = "#8e0f49";
const LEAF = "#1f9b6c";
const SEEDS = ["#d8206f", "#2f9ae0", "#cf8a10"]; // protein, carbs, fat: from the middle to the edge

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // the same rule as src/seeds/golden.ts
const PETALS = 13;
const COUNT = 34; // few enough to stay clear on a small icon

/** A ring of petals or leaves around the disc. `shift` moves it by a part of one step. */
function ring(d, fill, shift) {
  return Array.from({ length: PETALS }, (_, i) => `<path d="${d}" fill="${fill}" transform="rotate(${(((i + shift) * 360) / PETALS).toFixed(2)})"/>`).join("");
}

/** The seeds in their golden spiral. */
function seeds(radius) {
  const spacing = radius / Math.sqrt(COUNT + 0.5);
  return Array.from({ length: COUNT }, (_, i) => {
    const r = spacing * Math.sqrt(i + 0.5);
    const a = i * GOLDEN_ANGLE;
    const len = spacing * 1.9 * (0.86 + (0.14 * r) / radius);
    const wid = len * 0.68;
    const color = SEEDS[i < 8 ? 0 : i < 21 ? 1 : 2];
    const turn = `translate(${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}) rotate(${((a * 180) / Math.PI).toFixed(1)})`;
    const n = (v) => v.toFixed(1);
    return `<path transform="${turn}" fill="${color}" d="M${n(-len / 2)} 0C${n(-len * 0.42)} ${n(-wid / 2)} ${n(len * 0.18)} ${n(-wid * 0.62)} ${n(len / 2)} 0C${n(len * 0.18)} ${n(wid * 0.62)} ${n(-len * 0.42)} ${n(wid / 2)} ${n(-len / 2)} 0Z"/>`;
  }).join("");
}

/**
 * The icon as SVG text.
 * rounded: rounded corners (for the "any" icons); scale: picture size inside the 512 x 512 square
 * (1 = full size, smaller for the maskable icon so Android's circle crop never cuts it).
 */
function iconSvg({ rounded, scale }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" ${rounded ? 'rx="116"' : ""} fill="${PAGE}"/>
  <g transform="translate(256 256) scale(${scale})">
    ${ring("M-30 -140C-40 -180 -18 -212 0 -232C18 -212 40 -180 30 -140Z", LEAF, 0.5)}
    ${ring("M-32 -130C-64 -172 -46 -206 0 -214C46 -206 64 -172 32 -130Z", PETAL, 0)}
    ${ring("M-3 -150L0 -192L3 -150Z", PETAL_LINE, 0)}
    <circle r="162" fill="${DISC}"/>
    ${seeds(141)}
  </g>
</svg>`;
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon.svg", iconSvg({ rounded: true, scale: 1 }));

const outputs = [
  { file: "icon-192.png", size: 192, opts: { rounded: true, scale: 1 }, transparent: true },
  { file: "icon-512.png", size: 512, opts: { rounded: true, scale: 1 }, transparent: true },
  { file: "icon-maskable-512.png", size: 512, opts: { rounded: false, scale: 0.8 }, transparent: false },
  { file: "apple-touch-icon.png", size: 180, opts: { rounded: false, scale: 0.95 }, transparent: false },
];

const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
for (const o of outputs) {
  await page.setViewportSize({ width: o.size, height: o.size });
  const svg = iconSvg(o.opts).replace("<svg ", `<svg width="${o.size}" height="${o.size}" `);
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`);
  await page.screenshot({ path: `public/icons/${o.file}`, omitBackground: o.transparent });
  console.log(`wrote public/icons/${o.file}`);
}
await browser.close();
