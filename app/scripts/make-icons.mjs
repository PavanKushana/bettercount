/**
 * make-icons.mjs - draws the app icon (a measuring dial with an orange needle on ink black)
 * and saves it in every size the phone needs.
 *
 * Run from the app folder:  npm run icons
 * It writes public/icons/: icon.svg (browser tab), icon-192.png and icon-512.png (home screen),
 * icon-maskable-512.png (Android shapes it into a circle or squircle, so the dial sits inside the safe zone),
 * apple-touch-icon.png (iPhone home screen, no transparency).
 * The PNGs are made by opening the SVG in Microsoft Edge (already on Windows) through Playwright
 * and taking a screenshot, so no extra image tool is needed.
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const INK = "#15171a"; // tokens.css --ink
const FACE = "#f2f1ed"; // tokens.css --bg (light)
const SIGNAL = "#e8501a"; // tokens.css --signal

/** A point on a circle: angle in degrees as SVG draws them (0 = right, 90 = down). */
function point(cx, cy, r, deg) {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

/** An arc going clockwise from one angle to another. */
function arc(cx, cy, r, from, to) {
  const [x1, y1] = point(cx, cy, r, from);
  const [x2, y2] = point(cx, cy, r, to);
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

/**
 * The icon as SVG text.
 * rounded: rounded corners (for the "any" icons); scale: dial size inside the 512 x 512 square
 * (1 = full size, smaller for the maskable icon so Android's circle crop never cuts it).
 */
function iconSvg({ rounded, scale }) {
  const cx = 256;
  const cy = 256 + 26 * scale; // the dial is open at the bottom, so its centre sits a bit low
  const r = 150 * scale;
  const band = 36 * scale;
  const start = 150; // the same 240-degree scale as the app's dial
  const end = 390;
  const value = start + 240 * 0.72; // the needle at about 3/4
  const [nx, ny] = point(cx, cy, r - 30 * scale, value);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ""} fill="${INK}"/>
  <path d="${arc(cx, cy, r, start, end)}" fill="none" stroke="${FACE}" stroke-opacity="0.18" stroke-width="${band}" stroke-linecap="round"/>
  <path d="${arc(cx, cy, r, start, value)}" fill="none" stroke="${FACE}" stroke-width="${band}" stroke-linecap="round"/>
  <line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="${SIGNAL}" stroke-width="${26 * scale}" stroke-linecap="round"/>
  <circle cx="${cx}" cy="${cy}" r="${30 * scale}" fill="${FACE}"/>
  <circle cx="${cx}" cy="${cy}" r="${11 * scale}" fill="${SIGNAL}"/>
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
