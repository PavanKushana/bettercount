/**
 * WeekField.tsx - the week as a field of flowers. The height of a flower is the calories of that day, the line is your
 * target. The seeds show where the calories came from, petals grow with protein, the leaves on the stem with fibre.
 *
 * Moving over the field makes wind. A tap chooses a day and shows its numbers; the same numbers are in the table below.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatDay, weekdayLetter } from "../lib/dates";
import { fmtFiber, fmtG, fmtInt } from "../lib/format";
import { motionAllowed } from "../lib/motion";
import type { Targets } from "../lib/targets";
import type { NutrientTotals } from "../lib/types";
import { spacingFor } from "../seeds/golden";
import { SEED_KINDS, seedCounts } from "../seeds/mix";
import { SeedPrint } from "../seeds/SeedPrint";
import { seedPath } from "../seeds/seedPath";

export interface DayTotal {
  day: string;
  logged: boolean;
  n: NutrientTotals;
}

const W = 360;
const H = 300;
const GROUND = 244;
const TOP = 40;
const SLOT = W / 7;
const HEAD = 14; // the disc of a flower
const SEEDS = 21;
const SEED_PATHS = Array.from({ length: SEEDS }, (_, i) => seedPath(i, spacingFor(SEEDS, HEAD - 1.2), 0, 0, HEAD));
const PETALS = 13;

interface Props {
  totals: DayTotal[];
  targets: Targets;
  today: string;
  onOpenDay: (day: string) => void;
}

/** How far each stem bends right now, moved by springs. Returns refs the drawing hangs on. */
function useWind(tops: number[]) {
  const stems = useRef<(SVGPathElement | null)[]>([]);
  const heads = useRef<(SVGGElement | null)[]>([]);
  const bend = useRef(tops.map(() => ({ x: 0, v: 0 })));
  const frame = useRef(0);
  const last = useRef(0);
  const topsRef = useRef(tops);
  useEffect(() => {
    topsRef.current = tops;
  });

  /** Draws every stem for its bend. */
  const paint = (time: number) => {
    let moving = false;
    const still = !motionAllowed();
    const dt = Math.min((time - last.current) / 1000, 0.04);
    last.current = time;
    topsRef.current.forEach((top, i) => {
      const b = bend.current[i];
      const breeze = still ? 0 : Math.sin(time / 900 + i * 1.1) * 2.2;
      if (!still) {
        b.v += (34 * (breeze - b.x) - 3.4 * b.v) * dt;
        b.x += b.v * dt;
        moving = true;
      }
      const x = SLOT * (i + 0.5);
      const tall = GROUND - top;
      const dx = b.x * Math.min(tall / 120, 1.3);
      stems.current[i]?.setAttribute("d", `M${x} ${GROUND + 4}Q${x} ${GROUND - tall * 0.55} ${x + dx} ${top}`);
      heads.current[i]?.setAttribute("transform", `translate(${x + dx} ${top}) rotate(${dx * 1.4})`);
    });
    if (moving && !document.hidden) frame.current = requestAnimationFrame(paint);
  };

  useEffect(() => {
    last.current = performance.now();
    frame.current = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame.current);
    // paint only reads refs; it runs once and keeps itself going
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!motionAllowed()) paint(performance.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tops.join()]);

  /** A gust at one place of the field, with a strength in pixels. */
  const gust = (x: number, strength: number) => {
    bend.current.forEach((b, i) => {
      const near = Math.exp(-(((x - SLOT * (i + 0.5)) / 60) ** 2));
      b.v += strength * near;
    });
  };
  return { stems, heads, gust };
}

export function WeekField({ totals, targets, today, onOpenDay }: Props) {
  const lastLogged = totals.reduce((found, t, i) => (t.logged ? i : found), -1);
  const todayAt = totals.findIndex((t) => t.day === today);
  const [chosen, setChosen] = useState<number | null>(null);
  const at = chosen ?? (todayAt >= 0 && totals[todayAt].logged ? todayAt : lastLogged >= 0 ? lastLogged : Math.max(todayAt, 0));
  const pick = totals[at];

  const max = Math.max(targets.kcal * 1.22, ...totals.map((t) => t.n.kcal * 1.02));
  const y = (kcal: number) => GROUND - (kcal / max) * (GROUND - TOP);
  const tops = totals.map((t) => (t.logged ? y(t.n.kcal) : GROUND - 16));
  const { stems, heads, gust } = useWind(tops);
  const lastX = useRef<number | null>(null);

  /** Wind follows the finger or mouse. */
  function onMove(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    if (lastX.current !== null) gust(x, Math.max(-26, Math.min(26, (x - lastX.current) * 5)));
    lastX.current = x;
  }
  const share = (value: number, target: number) => Math.min(target > 0 ? value / target : 0, 1);

  return (
    <div className="week-field">
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Calories per day this week, compared with your target" onPointerMove={onMove} onPointerLeave={() => (lastX.current = null)}>
        <path className="field-soil" d={`M0 ${GROUND + 6}Q60 ${GROUND - 4} 130 ${GROUND + 3}T260 ${GROUND + 1}T360 ${GROUND + 4}V${H}H0Z`} />
        <line className="target-line" x1="0" x2={W} y1={y(targets.kcal)} y2={y(targets.kcal)} />
        <text className="target-word" x={W - 2} y={y(targets.kcal) - 7} textAnchor="end">
          target {fmtInt(targets.kcal)}
        </text>
        {totals.map((t, i) => {
          const x = SLOT * (i + 0.5);
          const future = t.day > today;
          const protein = share(t.n.protein, targets.protein);
          const fiber = share(t.n.fiber, targets.fiber);
          const counts = t.logged ? seedCounts(t.n, SEEDS) : [];
          const tall = GROUND - tops[i];
          const over = t.n.kcal > targets.kcal * 1.1;
          let next = 0;
          const choose = () => {
            gust(x, i % 2 ? 46 : -46);
            if (at === i && chosen !== null && !future) onOpenDay(t.day);
            else setChosen(i);
          };
          return (
            <g
              key={t.day}
              className={i === at ? "field-day on" : "field-day"}
              role="button"
              tabIndex={future ? -1 : 0}
              aria-disabled={future || undefined}
              aria-pressed={i === at}
              aria-label={`${formatDay(t.day)}: ${t.logged ? `${fmtInt(t.n.kcal)} kcal${over ? ", over the target" : ""}` : "nothing logged"}`}
              onClick={future ? undefined : choose}
              onKeyDown={(e: KeyboardEvent) => {
                if (future || (e.key !== "Enter" && e.key !== " ")) return;
                e.preventDefault();
                choose();
              }}
            >
              <rect className="field-hit" x={x - SLOT / 2 + 1} y="4" width={SLOT - 2} height={H - 8} rx="16" />
              {!future && <path ref={(el) => void (stems.current[i] = el)} className={t.logged ? "field-stem" : "field-stem bud"} style={{ animationDelay: `${i * 70}ms` }} />}
              {t.logged && fiber > 0 && (
                <g className="field-leaf" style={{ transform: `translate(${x}px, ${GROUND - tall * 0.32}px) scale(${0.35 + 0.65 * fiber})` }}>
                  <path d="M0 8c-14 0 -21 -7 -23 -17c12 -1 21 5 23 17Z" />
                  <path d="M0 -4c14 0 21 -7 23 -17c-12 -1 -21 5 -23 17Z" />
                </g>
              )}
              {!future && (
                <g ref={(el) => void (heads.current[i] = el)}>
                  <g className="field-head" style={{ animationDelay: `${250 + i * 70}ms` }}>
                    {t.logged ? (
                      <>
                        {Array.from({ length: PETALS }, (_, k) => (
                          <path
                            key={k}
                            className="field-petal"
                            d="M0 0C5 -3 6 -8 0 -13C-6 -8 -5 -3 0 0Z"
                            transform={`rotate(${(k * 360) / PETALS}) translate(0 ${-(HEAD - 5)}) scale(1 ${Math.max(protein, 0.02)})`}
                          />
                        ))}
                        <circle r={HEAD} className="field-disc" />
                        {SEED_KINDS.map((kind, k) => {
                          const from = next;
                          next += counts[k];
                          return counts[k] > 0 ? <path key={kind} d={SEED_PATHS.slice(from, next).join("")} className={`seed-${kind}`} /> : null;
                        })}
                      </>
                    ) : (
                      <path className="field-bud" d="M0 2C-6 -2 -6 -9 0 -14C6 -9 6 -2 0 2Z" />
                    )}
                  </g>
                </g>
              )}
              {over && (
                <text className="field-over" x={x} y={tops[i] - HEAD - 18} textAnchor="middle">
                  over
                </text>
              )}
              <text className="field-letter" x={x} y={GROUND + 26} textAnchor="middle">
                {weekdayLetter(t.day)}
              </text>
              <text className="field-kcal" x={x} y={GROUND + 44} textAnchor="middle">
                {t.logged ? fmtInt(t.n.kcal) : future ? "" : "-"}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="field-pick" key={pick.day}>
        <SeedPrint n={pick.n} size={54} />
        <p className="grow" aria-live="polite">
          <b>{formatDay(pick.day)}</b>
          <span className="line small">
            {pick.logged ? `${fmtInt(pick.n.kcal)} kcal · ${fmtG(pick.n.protein)} protein · ${fmtFiber(pick.n)} fibre` : "Nothing logged"}
          </span>
        </p>
        <button type="button" className="btn btn-sm" onClick={() => onOpenDay(pick.day)} disabled={pick.day > today} aria-label={`Open ${formatDay(pick.day)}`}>
          Open
        </button>
      </div>
    </div>
  );
}
