/**
 * colors.ts - the design tokens for drawings on a canvas. A canvas does not understand CSS variables, so the real
 * colours are read from the page, and read again when the light of the day or light and dark mode change.
 */
import { useEffect, useState } from "react";

const NAMES = ["page", "card", "edge", "ink", "ink-2", "line-strong", "sun", "protein", "fiber", "fat", "carbs"] as const;

export type ColorName = (typeof NAMES)[number];
export type Colors = Record<ColorName, string>;

/** Asks the browser what each token really is right now. */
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

/** The colours of this moment. */
export function useColors(): Colors {
  const [colors, setColors] = useState<Colors>(readColors);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame); // the sun can change the light many times a second
      frame = requestAnimationFrame(() => setColors(readColors()));
    };
    const page = new MutationObserver(update);
    page.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });
    const phone = window.matchMedia?.("(prefers-color-scheme: dark)");
    phone?.addEventListener("change", update);
    update();
    return () => {
      cancelAnimationFrame(frame);
      page.disconnect();
      phone?.removeEventListener("change", update);
    };
  }, []);
  return colors;
}
