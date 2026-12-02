/**
 * WaterCard.tsx - drinks on Today: six glasses, one for every glass of the guide amount. Each is made of five plates of
 * water; a tap on the button fills the next one.
 * The amount is a guide (DGE: about 1.5 litres a day), so there is no "failed" and no red.
 */
import type { CSSProperties } from "react";
import { changeWater } from "../db";
import { fmtWater, WATER } from "../lib/water";
import { MinusIcon, PlusIcon } from "../components/Icons";

const GLASSES = WATER.guideMl / WATER.glassMl;
const PLATES = 5;

export function WaterCard({ day, ml }: { day: string; ml: number }) {
  const full = ml >= WATER.guideMl;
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
      <div className="glasses" aria-hidden="true">
        {Array.from({ length: GLASSES }, (_, g) => {
          const fill = Math.min(Math.max(ml / WATER.glassMl - g, 0), 1);
          return (
            <span key={g} className={fill >= 1 ? "glass full" : "glass"}>
              {Array.from({ length: PLATES }, (_, k) => {
                const i = PLATES - 1 - k; // the first plate is at the bottom
                return <i key={i} className={fill * PLATES > i + 0.01 ? "on" : undefined} style={{ "--i": i } as CSSProperties} />;
              })}
            </span>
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
