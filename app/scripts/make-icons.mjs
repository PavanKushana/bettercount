/**
 * make-icons.mjs - draws the app icon (the figure made of slices with its arms up, in front of the sliced sun)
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
const SKY = "#b5e7f5"; // midday
const SUN = "#ff8a1f";
const INK = "#10281f";
const KINDS = ["#a8165a", "#1f9b6c", "#1f6fd0"]; // protein, fibre, carbs

/** One slice: middle, width, colour, and its turn in degrees. */
function slice(x, y, w, color, turn = 0, h = 21) {
  return `<rect x="${(-w / 2).toFixed(1)}" y="${-h / 2}" width="${w.toFixed(1)}" height="${h}" rx="6.5" fill="${color}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)})"/>`;
}

/** The figure with few, thick slices, so it stays clear on a small icon. Coloured from the feet up, like a day. */
function figure() {
  const out = [];
  const step = 27;
  const feet = 474;
  // legs
  [44, 46, 50, 55, 61].forEach((w, i) => {
    for (const side of [-1, 1]) out.push(slice(256 + side * (44 - i * 1.6), feet - i * step, w, KINDS[Math.min(i, 2)]));
  });
  // body
  [122, 110, 122, 134].forEach((w, i) => out.push(slice(256, feet - (i + 5) * step, w, i === 0 ? KINDS[2] : INK)));
  // neck and head
  out.push(slice(256, feet - 9 * step, 42, INK));
  [78, 92, 74].forEach((w, i) => out.push(slice(256, feet - (10 + i) * step, w, INK)));
  // arms
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      out.push(slice(256 + side * (94 + 84 * t), 248 - 148 * t - 12 * t * t, 54 - 16 * t, INK, side * (34 - 12 * t), 19));
    }
  }
  return out.join("");
}

/** The sun behind the head: a circle cut into slices. */
function sun() {
  const cuts = Array.from({ length: 8 }, (_, i) => `<rect x="60" y="${84 + i * 46}" width="392" height="9" fill="${SKY}"/>`).join("");
  return `<clipPath id="sun"><circle cx="256" cy="244" r="188"/></clipPath><g clip-path="url(#sun)"><rect width="512" height="512" fill="${SUN}"/>${cuts}</g>`;
}

/**
 * The icon as SVG text.
 * rounded: rounded corners (for the "any" icons); scale: picture size inside the 512 x 512 square
 * (1 = full size, smaller for the maskable icon so Android's circle crop never cuts it).
 */
function iconSvg({ rounded, scale }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ""} fill="${SKY}"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -268)">${sun()}${figure()}</g>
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
