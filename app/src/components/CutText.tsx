/**
 * CutText.tsx - words and numbers cut into four slices, like the figure:
 *  - CutText slides its slices into line when it appears
 *  - CutNumber counts to its new value, and its slices slide apart while it moves
 * Screen readers get the plain text; the slices are only for the eyes.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { motionAllowed } from "../lib/motion";
import { clamp, ease } from "../figure/maths";

/** Where the four cuts are, in percent from the top and from the bottom of the line. */
const CUTS = [
  { top: -20, bottom: 66 },
  { top: 34, bottom: 50 },
  { top: 50, bottom: 34 },
  { top: 66, bottom: -40 },
];

/** The four slices, all with the same text. */
function Slices({ text }: { text: string }) {
  return CUTS.map((c, i) => (
    <span key={i} className="cut-slice" aria-hidden="true" style={{ "--i": i, "--way": i % 2 ? -1 : 1, "--top": `${c.top}%`, "--bottom": `${c.bottom}%` } as CSSProperties}>
      {text}
    </span>
  ));
}

export function CutText({ text, className }: { text: string; className?: string }) {
  return (
    <span className={`cut enter${className ? ` ${className}` : ""}`} key={text}>
      <span className="sr-only">{text}</span>
      <Slices text={text} />
    </span>
  );
}

interface NumberProps {
  value: number;
  format: (value: number) => string;
  digits?: number; // after the point
  from?: number; // counts up from here when it appears; without it the number just stands there
  className?: string;
}

const MAX_SHEAR = 13; // pixels

export function CutNumber({ value, format, digits = 0, from, className }: NumberProps) {
  const box = useRef<HTMLSpanElement>(null);
  const run = useRef({ shown: from ?? value, shear: 0, speed: 0 });
  const [first] = useState(() => format(from ?? value)); // later texts are written straight into the page, many times a second
  const formatRef = useRef(format);
  useEffect(() => {
    formatRef.current = format;
  });

  useEffect(() => {
    const el = box.current;
    const s = run.current;
    if (!el) return;
    let text = "";
    const write = () => {
      const next = formatRef.current(s.shown);
      if (next === text) return;
      text = next;
      for (const slice of el.querySelectorAll(".cut-slice")) slice.textContent = next;
    };
    if (!motionAllowed()) {
      s.shown = value;
      write();
      return;
    }
    const near = 0.5 / 10 ** digits;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = clamp((now - last) / 1000, 0.004, 0.034);
      last = now;
      const before = s.shown;
      s.shown = Math.abs(value - s.shown) < near ? value : ease(s.shown, value, 8, dt);
      const push = clamp(((s.shown - before) / dt) * (digits ? 1.2 : 0.012), -MAX_SHEAR, MAX_SHEAR);
      s.speed += (320 * (push - s.shear) - 17 * s.speed) * dt;
      s.shear += s.speed * dt;
      write();
      el.style.setProperty("--shear", `${s.shear.toFixed(1)}px`);
      if (s.shown !== value || Math.abs(s.shear) > 0.1 || Math.abs(s.speed) > 1) frame = requestAnimationFrame(step);
      else el.style.removeProperty("--shear");
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, digits]);

  return (
    <span className={`cut${className ? ` ${className}` : ""}`} ref={box}>
      <span className="sr-only">{format(value)}</span>
      <Slices text={first} />
    </span>
  );
}
