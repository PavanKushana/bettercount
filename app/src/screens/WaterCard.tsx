/**
 * WaterCard.tsx - drinks on Today: a glass that fills up, +250 ml per tap.
 * The amount is a guide (DGE: about 1.5 litres a day), so there is no "failed" and no red.
 */
import { useId } from "react";
import { changeWater } from "../db";
import { fmtWater, glassLevel, WATER } from "../lib/water";
import { MinusIcon, PlusIcon } from "../components/Icons";

export function WaterCard({ day, ml }: { day: string; ml: number }) {
  const full = ml >= WATER.guideMl;
  return (
    <section className="card water" aria-labelledby="water-title">
      <Glass ml={ml} />
      <div className="grow stack-sm">
        <h2 className="h3" id="water-title">
          Drinks
        </h2>
        <p role="status">
          <b className="mono water-read">{fmtWater(ml)}</b> <span className="small muted">of about {fmtWater(WATER.guideMl)}</span>
        </p>
        <div className="row">
          <button type="button" className="btn btn-sm" aria-label={`Add ${WATER.glassMl} ml`} onClick={() => void changeWater(day, WATER.glassMl)}>
            <PlusIcon size={18} /> {WATER.glassMl} ml
          </button>
          <button type="button" className="icon-btn" aria-label={`Take away ${WATER.glassMl} ml`} disabled={ml === 0} onClick={() => void changeWater(day, -WATER.glassMl)}>
            <MinusIcon />
          </button>
        </div>
        <p className="small muted">{full ? "You are there. More in heat or with sport." : "A guide (DGE). More in heat or with sport."}</p>
      </div>
    </section>
  );
}

/** A wave that repeats every 40 units: the CSS animation moves it 40 to the side, so it never seems to end. */
function wave(y: number): string {
  return `M-40 ${y}${"q10 -5 20 0t20 0".repeat(4)}V120H-40Z`;
}

/** The glass. The water stands at the share of the guide amount, with two waves moving against each other. */
function Glass({ ml }: { ml: number }) {
  const clip = useId();
  const level = glassLevel(ml);
  return (
    <svg className="glass" viewBox="0 0 64 84" width="64" height="84" aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <path d="M8 5h48l-6 68a6 6 0 0 1-6 5H20a6 6 0 0 1-6-5Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect className="glass-back" x="0" y="0" width="64" height="84" />
        {/* empty: the water waits below the bottom; full: it stands just under the rim */}
        <g className="glass-water" style={{ transform: `translateY(${86 - level * 70}px)` }}>
          <path className="glass-wave back" d={wave(0)} />
          <path className="glass-wave" d={wave(3)} />
        </g>
        <path className="glass-shine" d="M15 9h6l4 60h-4Z" />
      </g>
      <path className="glass-edge" d="M8 5h48l-6 68a6 6 0 0 1-6 5H20a6 6 0 0 1-6-5Z" />
    </svg>
  );
}
