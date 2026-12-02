/**
 * WaterCard.tsx - drinks on Today: six drops, one for every glass of the guide amount. A tap fills the next one.
 * The amount is a guide (DGE: about 1.5 litres a day), so there is no "failed" and no red.
 */
import { useId, type CSSProperties } from "react";
import { changeWater } from "../db";
import { fmtWater, WATER } from "../lib/water";
import { MinusIcon, PlusIcon } from "../components/Icons";

const DROPS = WATER.guideMl / WATER.glassMl;
const DROP = "M20 2C30 14 38 24 38 35A18 18 0 0 1 2 35C2 24 10 14 20 2Z";

export function WaterCard({ day, ml }: { day: string; ml: number }) {
  const full = ml >= WATER.guideMl;
  const clip = useId();
  return (
    <section className="card water" aria-labelledby="water-title">
      <div className="spread">
        <h2 className="h3" id="water-title">
          Drinks
        </h2>
        <p role="status" className="num">
          <b className="water-read">{fmtWater(ml)}</b> <span className="small muted">of about {fmtWater(WATER.guideMl)}</span>
        </p>
      </div>
      <div className="drops" aria-hidden="true">
        <svg width="0" height="0">
          <clipPath id={clip}>
            <path d={DROP} />
          </clipPath>
        </svg>
        {Array.from({ length: DROPS }, (_, i) => {
          const fill = Math.min(Math.max(ml / WATER.glassMl - i, 0), 1);
          return (
            <svg key={i} viewBox="0 0 40 54" className={fill >= 1 ? "drop full" : "drop"} style={{ "--i": i } as CSSProperties}>
              <path className="drop-back" d={DROP} />
              <g clipPath={`url(#${clip})`}>
                <path className="drop-water" style={{ transform: `translateY(${fill > 0 ? (1 - fill) * 46 - 4 : 56}px)` }} d="M-40 4q10 -6 20 0t20 0t20 0t20 0t20 0V64H-40Z" />
              </g>
            </svg>
          );
        })}
      </div>
      <div className="row">
        <button type="button" className="btn btn-sm" aria-label={`Add ${WATER.glassMl} ml`} onClick={() => void changeWater(day, WATER.glassMl)}>
          <PlusIcon size={18} /> {WATER.glassMl} ml
        </button>
        <button type="button" className="icon-btn" aria-label={`Take away ${WATER.glassMl} ml`} disabled={ml === 0} onClick={() => void changeWater(day, -WATER.glassMl)}>
          <MinusIcon />
        </button>
        <p className="small muted grow">{full ? "You are there. More in heat or with sport." : "A guide (DGE). More in heat or with sport."}</p>
      </div>
    </section>
  );
}
