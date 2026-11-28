/**
 * Dial.tsx - the day drawn as a measuring dial, like a speedometer (the big picture on the Today screen).
 *
 *  - it is built in LAYERS (metal rim, printed face, needle, glass) that stand apart in depth, so it leans in 3D
 *    when you move a finger, the mouse or the phone (see lib/tilt.ts)
 *  - the SCALE runs from 0 to a bit past your calorie target, with a small tick every 100 kcal
 *  - the BAND on the scale fills up with the calories you have eaten, and the NEEDLE points at the same spot
 *  - the TARGET is the small triangle above the scale; the part after it is the "red line" (over target)
 *  - the readout in the middle says how many calories are left today (or how many over)
 *
 * The face and the needle are plain SVG (drawings made of lines and arcs), so they stay sharp on every screen.
 * React always draws the final state; GSAP only animates from the old numbers to the new ones
 * (the needle swings and settles like a real meter). With "reduce motion" switched on, it simply jumps.
 *
 * MiniDial (bottom of the file) is the small version used on the Week screen.
 */
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef } from "react";
import { dialScale, SCALE_START as START, SCALE_SWEEP as SWEEP, scaleLabel } from "../lib/dialScale";
import { fmtInt } from "../lib/format";
import { motionAllowed } from "../lib/motion";
import { useTilt } from "../lib/tilt";

gsap.registerPlugin(useGSAP);

// Geometry of the big dial (SVG units; the drawing scales to the screen width)
const W = 320;
const H = 320;
const CX = 160;
const CY = 160;
const R = 124; // the band (calories eaten)
const BAND_W = 10;
const TICK_OUT = R - BAND_W / 2 - 4; // ticks start just inside the band
const LABEL_R = R - 36; // the numbers on the scale

/** The angle for a share of the scale: 0 = start, 1 = end. */
function angleFor(share: number): number {
  return START + SWEEP * Math.min(Math.max(share, 0), 1);
}

/** A point on a circle around (cx, cy) at an angle. */
function point(cx: number, cy: number, radius: number, angleDeg: number): [number, number] {
  const a = (angleDeg * Math.PI) / 180;
  return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
}

/** An SVG arc going clockwise from one angle to another. */
function arcPath(cx: number, cy: number, radius: number, fromDeg: number, toDeg: number): string {
  const [x1, y1] = point(cx, cy, radius, fromDeg);
  const [x2, y2] = point(cx, cy, radius, toDeg);
  const large = toDeg - fromDeg > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/** How full the two bands are: the part up to the target, and the part past it (both 0 to 1). */
function bandShares(kcal: number, kcalTarget: number, max: number): { kept: number; over: number } {
  if (kcalTarget <= 0) return { kept: 0, over: 0 };
  const kept = Math.min(kcal / kcalTarget, 1);
  const over = kcal > kcalTarget ? Math.min((kcal - kcalTarget) / (max - kcalTarget), 1) : 0;
  return { kept, over };
}

interface DialProps {
  kcal: number; // calories eaten
  kcalTarget: number; // your daily target
}

/** The big dial with the calories scale, the needle and the readout. */
export function DayDial({ kcal, kcalTarget }: DialProps) {
  const root = useRef<HTMLDivElement>(null);
  const glare = useRef<HTMLSpanElement>(null);
  useTilt(root, glare);
  const prev = useRef<{ angle: number; kept: number; over: number; left: number } | null>(null);

  const { max, step } = dialScale(kcalTarget, kcal);
  const angle = angleFor(kcal / max);
  const targetAngle = angleFor(kcalTarget / max);
  const { kept, over } = bandShares(kcal, kcalTarget, max);
  const left = kcalTarget - kcal;
  const minor = step / 5; // 100 kcal when the step is 500

  // Swing the needle, fill the bands and count the readout from the old numbers to the new ones
  useGSAP(
    () => {
      const before = prev.current;
      prev.current = { angle, kept, over, left };
      if (!motionAllowed() || !root.current) return;
      const from = before ?? { angle: START, kept: 0, over: 0, left: kcalTarget };
      const needle = root.current.querySelector(".dial-needle");
      if (needle) {
        gsap.fromTo(
          needle,
          { attr: { transform: `rotate(${from.angle} ${CX} ${CY})` } },
          { attr: { transform: `rotate(${angle} ${CX} ${CY})` }, duration: 1.6, ease: "elastic.out(1, 0.55)" },
        );
      }
      const keptBand = root.current.querySelector(".dial-kept");
      if (keptBand) {
        gsap.fromTo(
          keptBand,
          { attr: { "stroke-dasharray": `${from.kept * 1000} 1000` } },
          { attr: { "stroke-dasharray": `${kept * 1000} 1000` }, duration: 1.1, ease: "power3.out" },
        );
      }
      const overBand = root.current.querySelector(".dial-over");
      if (overBand) {
        gsap.fromTo(
          overBand,
          { attr: { "stroke-dasharray": `${from.over * 1000} 1000` } },
          { attr: { "stroke-dasharray": `${over * 1000} 1000` }, duration: 1.1, ease: "power3.out", delay: 0.15 },
        );
      }
      const readout = root.current.querySelector(".dial-read");
      if (readout) {
        const counter = { v: Math.abs(from.left) };
        readout.textContent = fmtInt(counter.v); // start from the old number before the first frame
        gsap.to(counter, {
          v: Math.abs(left),
          duration: 1.1,
          ease: "power3.out",
          onUpdate: () => {
            readout.textContent = fmtInt(counter.v);
          },
        });
      }
    },
    { dependencies: [angle, kept, over, left], scope: root },
  );

  // The ticks: a short one every 100 kcal, a long one with a number on every step
  const ticks = [];
  for (let v = 0; v <= max; v += minor) {
    const major = v % step === 0;
    const a = angleFor(v / max);
    const [x1, y1] = point(CX, CY, TICK_OUT, a);
    const [x2, y2] = point(CX, CY, TICK_OUT - (major ? 11 : 5), a);
    ticks.push(<line key={`t${v}`} className={major ? "dial-tick major" : "dial-tick"} x1={x1} y1={y1} x2={x2} y2={y2} />);
    if (major) {
      const [lx, ly] = point(CX, CY, LABEL_R, a);
      ticks.push(
        <text key={`l${v}`} className="dial-scale" x={lx} y={ly} textAnchor="middle" dominantBaseline="central">
          {scaleLabel(v)}
        </text>,
      );
    }
  }

  // The target triangle sits just outside the band, pointing at the scale
  const [tx, ty] = point(CX, CY, R + BAND_W / 2 + 3, targetAngle);
  const [bx1, by1] = point(CX, CY, R + BAND_W / 2 + 13, targetAngle - 3);
  const [bx2, by2] = point(CX, CY, R + BAND_W / 2 + 13, targetAngle + 3);
  const [cx1, cy1] = point(CX, CY, R + BAND_W / 2 + 1, targetAngle);
  const [cx2, cy2] = point(CX, CY, R - BAND_W / 2 - 1, targetAngle);

  const summary =
    `${fmtInt(kcal)} of ${fmtInt(kcalTarget)} kcal eaten. ` +
    (left >= 0 ? `${fmtInt(left)} kcal left.` : `${fmtInt(-left)} kcal over the target.`);

  return (
    <div className="dial-wrap">
      <div className="dial-stage">
        <div ref={root} className="dial-3d">
          <span className="dial-rim" />
          <span className="dial-face" />
          <svg className="dial-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
            {/* the scale: a quiet track, and the red line from the target to the end */}
            <path className="dial-track" d={arcPath(CX, CY, R, START, START + SWEEP)} strokeWidth={BAND_W} />
            <path className="dial-redline" d={arcPath(CX, CY, R, targetAngle, START + SWEEP)} strokeWidth={BAND_W} />

            {/* calories eaten: up to the target in ink, past it in red */}
            <path
              className="dial-kept"
              d={arcPath(CX, CY, R, START, targetAngle)}
              strokeWidth={BAND_W}
              pathLength={1000}
              strokeDasharray={`${kept * 1000} 1000`}
              opacity={kcal > 0 ? 1 : 0}
            />
            {over > 0 && (
              <path
                className="dial-over"
                d={arcPath(CX, CY, R, targetAngle, START + SWEEP)}
                strokeWidth={BAND_W}
                pathLength={1000}
                strokeDasharray={`${over * 1000} 1000`}
              />
            )}

            {ticks}

            {/* the target: a triangle above the band and a line across it */}
            <line className="dial-target-line" x1={cx1} y1={cy1} x2={cx2} y2={cy2} />
            <path className="dial-target" d={`M ${tx} ${ty} L ${bx1} ${by1} L ${bx2} ${by2} Z`} />

            {/* the readout */}
            {/* low enough that the needle never crosses it, even at 0 (needle pointing lower left) */}
            <text className="dial-read" x={CX} y={CY + 61} textAnchor="middle">
              {fmtInt(Math.abs(left))}
            </text>
            <text className={left < 0 ? "dial-unit over" : "dial-unit"} x={CX} y={CY + 81} textAnchor="middle">
              {left >= 0 ? "KCAL LEFT" : "KCAL OVER"}
            </text>
          </svg>
          {/* the needle stands above the face, drawn pointing right and turned to its angle; the tip is the signal colour */}
          <svg className="dial-svg dial-above" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            <g className="dial-needle" transform={`rotate(${angle} ${CX} ${CY})`}>
              <line className="dial-needle-body" x1={CX - 16} y1={CY} x2={CX + R - 44} y2={CY} />
              <line className="dial-needle-tip" x1={CX + R - 44} y1={CY} x2={CX + R - 16} y2={CY} />
            </g>
            <circle className="dial-hub" cx={CX} cy={CY} r="9" />
            <circle className="dial-hub-dot" cx={CX} cy={CY} r="3.4" />
          </svg>
          <span className="dial-glass">
            <span ref={glare} className="dial-glare" />
          </span>
        </div>
      </div>
      <p className="dial-caption">
        <b className="num">{fmtInt(kcal)}</b> eaten <span aria-hidden="true">·</span> target <b className="num">{fmtInt(kcalTarget)}</b> kcal
      </p>
    </div>
  );
}

/**
 * The small dial for the Week strip: only the band, on a fixed scale (target at 80%, the end = 125%),
 * so the seven days can be compared at a glance.
 */
export function MiniDial({ kcal, kcalTarget, empty }: { kcal: number; kcalTarget: number; empty: boolean }) {
  const c = 24;
  const cy = 25;
  const r = 18;
  const targetShare = 0.8;
  const share = kcalTarget > 0 ? Math.min(kcal / (kcalTarget * 1.25), 1) : 0;
  const kept = Math.min(share, targetShare);
  const [t1x, t1y] = point(c, cy, r + 5, angleFor(targetShare));
  const [t2x, t2y] = point(c, cy, r - 5, angleFor(targetShare));
  return (
    <svg viewBox="0 0 48 44" width="44" height="40" aria-hidden="true" className={empty ? "mini-dial empty" : "mini-dial"}>
      <path className="mini-track" d={arcPath(c, cy, r, START, START + SWEEP)} />
      {!empty && kept > 0 && <path className="mini-kept" d={arcPath(c, cy, r, START, angleFor(kept))} />}
      {!empty && share > targetShare && <path className="mini-over" d={arcPath(c, cy, r, angleFor(targetShare), angleFor(share))} />}
      <line className="mini-target" x1={t1x} y1={t1y} x2={t2x} y2={t2y} />
    </svg>
  );
}
