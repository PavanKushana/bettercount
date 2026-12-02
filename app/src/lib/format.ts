/**
 * format.ts - turns numbers into the text the screens show. One place, so every screen looks the same.
 */

import { text } from "./text";
import type { Nutrients } from "./types";

/** Whole number with a thousands comma: 1850 -> "1,850". */
export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString("en-GB");
}

/** Grams: whole numbers from 10 up, one decimal below ("4.5 g", "62 g"). */
export function fmtG(n: number): string {
  const rounded = n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  return `${rounded.toLocaleString("en-GB")} g`;
}

/** Fibre, which can be unknown or only partly known: "4.5 g", "at least 4.5 g" or "not known". */
export function fmtFiber(n: Pick<Nutrients, "fiber" | "fiberPartial">): string {
  if (n.fiber === null) return text.notKnown;
  return n.fiberPartial ? text.atLeast(fmtG(n.fiber)) : fmtG(n.fiber);
}

/** A quantity like 1, 1.5 or 0.25 without trailing zeros. */
export function fmtQty(n: number): string {
  return (Math.round(n * 100) / 100).toLocaleString("en-GB");
}

/**
 * "2 rotis", "1 bowl", "1.5 bowls": English plural for serving labels.
 * Simple rule (add "s") with a few exceptions; dosa -> dosas, idli -> idlis are fine with it.
 */
export function servingsLabel(qty: number, label: string): string {
  const plural = qty === 1 ? label : label.endsWith("s") ? label : `${label}s`;
  return `${fmtQty(qty)} ${plural}`;
}

/** Reads a number typed by a person; accepts "77,5" (German comma) as well as "77.5". */
export function parseNumber(text: string): number {
  const cleaned = text.trim().replace(",", ".");
  if (cleaned === "") return Number.NaN;
  return Number(cleaned);
}
