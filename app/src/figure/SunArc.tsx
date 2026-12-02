/**
 * SunArc.tsx - the path of the sun over the stage. The sun rests at the time it is. Pull it back, and the day goes back:
 * the light changes, and the meals leave the body again. Let it go, and the day plays forward to now.
 * The little plates on the path are the meals.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { motionAllowed } from "../lib/motion";
import type { Meal } from "../lib/types";
import { clockText, DAY_FROM, DAY_TO, dayPart, MEAL_HOUR } from "./light";
import { clamp, lerp } from "./maths";
import { KINDS } from "./mix";
import { StageOverlay, useStage } from "./Stage";

const DOTS = 64;
const HINT_KEY = "gramometer-sun-hint";
const HINT_ROOM = 56; // half the width of the hint: so far it stays away from the edges

/** A meal on the path, with the kinds (index in KINDS) it has most of. Empty = nothing eaten yet. */
export interface SunMark {
  meal: Meal;
  kinds: number[];
}

type Size = { width: number; height: number; big: boolean; safeTop: number };

/** A point of the path: part 0 = 6:00 on the left, 1 = 22:00 on the right. */
export function arcPoint(size: Size, part: number): [number, number] {
  const side = size.big ? 90 : 36;
  const top = size.safeTop + (size.big ? 64 : 42);
  const drop = size.big ? 130 : 46;
  return [lerp(side, size.width - side, part), top + drop * (2 * part - 1) ** 2];
}

/** Has the sun ever been dragged on this phone? Until then it says "Drag me". */
function hintSeen(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) !== null;
  } catch {
    return true;
  }
}
function forgetHint(): void {
  try {
    localStorage.setItem(HINT_KEY, "1");
  } catch {
    // storage blocked: the hint comes again next time, no harm done
  }
}

interface Props {
  home: number; // the hour where the sun rests
  restLabel: string | null; // what stands under it while it rests: the clock, or nothing on a day that is over
  hour: number; // where it is right now
  marks: SunMark[];
  hint: boolean; // is there something to see when it is dragged?
  onScrub: (hour: number | null) => void; // null = back home
}

export function SunArc({ home, restLabel, hour, marks, hint, onScrub }: Props) {
  const { size, world } = useStage();
  const [held, setHeld] = useState(false);
  const [showHint, setShowHint] = useState(() => !hintSeen());
  const grab = useRef(0); // where on the sun the finger is
  const flight = useRef(0);
  useEffect(() => () => cancelAnimationFrame(flight.current), []);
  const [x, y] = arcPoint(size, dayPart(hour));
  const resting = hour >= home;
  const label = resting ? restLabel : clockText(hour);

  /** Takes the sun to an hour, never later than its resting place. */
  const take = (to: number) => onScrub(clamp(Math.round(to * 12) / 12, DAY_FROM, home));

  /** Lets go: the day plays forward until now. */
  function goHome() {
    cancelAnimationFrame(flight.current);
    if (hour >= home || !motionAllowed()) return onScrub(null);
    const from = hour;
    const seconds = Math.min(0.5 + (home - from) * 0.16, 2.2);
    const start = performance.now();
    const step = (now: number) => {
      const k = clamp((now - start) / 1000 / seconds, 0, 1);
      if (k === 1) return onScrub(null);
      onScrub(lerp(from, home, k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2));
      flight.current = requestAnimationFrame(step);
    };
    flight.current = requestAnimationFrame(step);
  }

  /** The hour under a finger. */
  function under(e: PointerEvent<HTMLButtonElement>): number {
    const stage = e.currentTarget.parentElement!.getBoundingClientRect();
    const [a, b] = [arcPoint(size, 0)[0], arcPoint(size, 1)[0]];
    return lerp(DAY_FROM, DAY_TO, clamp((e.clientX - stage.left - grab.current - a) / (b - a), 0, 1));
  }

  /** The figure watches the sun while it is held. */
  function watch(on: boolean) {
    if (!world) return;
    world.gaze = on ? [clamp((x - size.width / 2) / (size.width * 0.4), -1, 1), -0.8] : null;
    world.wake();
  }

  function onKey(e: KeyboardEvent) {
    const by = { ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25, PageUp: 2, PageDown: -2, Home: -24, End: 24 }[e.key];
    if (e.key === "Escape") goHome();
    if (by === undefined) return;
    e.preventDefault();
    cancelAnimationFrame(flight.current);
    take(hour + by);
  }

  return (
    <StageOverlay>
      <svg className="sky" viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
        {Array.from({ length: DOTS + 1 }, (_, i) => {
          const part = i / DOTS;
          const [dx, dy] = arcPoint(size, part);
          if (marks.some((m) => m.kinds.length > 0 && Math.abs(dayPart(MEAL_HOUR[m.meal]) - part) < 0.02)) return null;
          return <circle key={i} className={part > dayPart(home) + 0.001 ? "sky-dot later" : "sky-dot"} cx={dx} cy={dy} r={i % 4 ? 1.3 : 2.4} />;
        })}
        {marks.map((m) => {
          const [mx, my] = arcPoint(size, dayPart(MEAL_HOUR[m.meal]));
          return (
            <g key={m.meal} className={Math.min(MEAL_HOUR[m.meal], home) <= hour ? "sky-meal eaten" : "sky-meal"}>
              {m.kinds.slice(0, 3).map((k, i) => (
                <rect key={i} className={`fill-${KINDS[k]}`} x={mx - 9} y={my - 8 + i * 5.5} width="18" height="4" rx="2" />
              ))}
            </g>
          );
        })}
      </svg>
      <button
        type="button"
        className={held ? "sun held" : "sun"}
        role="slider"
        aria-label="Time of the day"
        aria-valuemin={DAY_FROM}
        aria-valuemax={home}
        aria-valuenow={Number(hour.toFixed(2))}
        aria-valuetext={resting ? (restLabel ? `${restLabel}, the day so far` : "the whole day") : `${clockText(hour)}, the day until then`}
        style={{ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` }}
        onPointerDown={(e) => {
          cancelAnimationFrame(flight.current);
          grab.current = e.clientX - e.currentTarget.parentElement!.getBoundingClientRect().left - x;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          setHeld(true);
          setShowHint(false);
          forgetHint();
        }}
        onPointerMove={(e) => {
          if (!held) return;
          take(under(e));
          watch(true);
        }}
        onPointerUp={() => {
          setHeld(false);
          watch(false);
          goHome();
        }}
        onPointerCancel={() => {
          setHeld(false);
          watch(false);
          goHome();
        }}
        onKeyDown={onKey}
        onBlur={() => !held && !resting && goHome()}
      >
        <i className="sun-disc" aria-hidden="true" />
        {label && <span className="sun-time">{label}</span>}
        {showHint && hint && (
          <span className="sun-hint" style={{ marginLeft: clamp(HINT_ROOM - x, 0, HINT_ROOM) * 2 - clamp(x + HINT_ROOM - size.width, 0, HINT_ROOM) * 2 }} aria-hidden="true">
            Drag me
          </span>
        )}
      </button>
    </StageOverlay>
  );
}
