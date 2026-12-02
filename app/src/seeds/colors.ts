/**
 * colors.ts - the design tokens for drawings on a canvas. A canvas does not understand CSS variables, so the real
 * colours are read from the page, and read again when light and dark mode change.
 */
import { useEffect, useState } from "react";

const NAMES = [
  "page", "card", "ink", "line-strong", "pollen", "critical",
  "disc-1", "disc-2", "disc-3", "disc-ring", "socket", "goal-dot",
  "seed-protein", "seed-fiber", "seed-fat", "seed-carbs", "seed-other",
  "protein", "fiber", "fat", "carbs", "other",
  "petal-1", "petal-2", "leaf-1", "leaf-2", "deep",
] as const;

export type ColorName = (typeof NAMES)[number];
export type Colors = Record<ColorName, string>;

/** Asks the browser what each token really is right now ("rgb(43, 18, 51)"). */
function readColors(): Colors {
  const probe = document.createElement("span");
  probe.style.display = "none";
  document.body.append(probe);
  const out = {} as Colors;
  for (const name of NAMES) {
    probe.style.color = `var(--${name})`;
    out[name] = getComputedStyle(probe).color;
  }
  probe.remove();
  return out;
}

/** The colours of the current mode. Changes when the person switches light and dark. */
export function useColors(): Colors {
  const [colors, setColors] = useState<Colors>(readColors);
  useEffect(() => {
    const update = () => setColors(readColors());
    const theme = new MutationObserver(update);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const system = window.matchMedia?.("(prefers-color-scheme: dark)");
    system?.addEventListener("change", update);
    update();
    return () => {
      theme.disconnect();
      system?.removeEventListener("change", update);
    };
  }, []);
  return colors;
}

/** Lighter (k above 0, towards white) or darker (k under 0, towards black) than a "rgb(...)" colour. */
export function shade(rgb: string, k: number): string {
  const parts = rgb.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
  const [r, g, b] = parts.slice(0, 3).map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
  return `rgb(${r}, ${g}, ${b})`;
}
