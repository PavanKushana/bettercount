/**
 * WaterCard.tsx - drinks on Today: six glasses, one for every glass of the guide amount. Each is made of five plates of
 * water; a tap on the button pours in a cup, a glass or a bottle (you choose the size, the phone remembers it).
 * Drinks you logged as food (juice, milk, coffee) fill the glasses too; alcohol does not.
 * The amount is a guide (DGE: about 1.5 litres a day), so there is no "failed" and no red.
 */
import { useState, type CSSProperties } from "react";
import { changeWater } from "../db";
import { fmtWater, getTapSize, setTapSize, SIZES, WATER, type SizeMl } from "../lib/water";
import { MinusIcon, PlusIcon } from "../components/Icons";

const GLASSES = WATER.guideMl / WATER.glassMl;
const PLATES = 5;

interface Props {
  day: string;
  tapped: number; // ml added with the buttons
  fromFood: number; // ml of drinks logged as food
}

export function WaterCard({ day, tapped, fromFood }: Props) {
  const [size, setSize] = useState<SizeMl>(getTapSize);
  const ml = tapped + fromFood;
  const full = ml >= WATER.guideMl;

  /** Picks the size of the next taps and remembers it. */
  function choose(next: SizeMl) {
    setSize(next);
    setTapSize(next);
  }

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
      {fromFood > 0 && <p className="small ink-2">Of that, {fmtWater(fromFood)} from drinks you logged with your food.</p>}
      <div className="chips water-sizes" role="radiogroup" aria-label="Size of one tap">
        {SIZES.map((s) => (
          <button key={s.ml} type="button" role="radio" className="chip" aria-checked={s.ml === size} aria-label={`${s.name} ${s.ml} ml`} onClick={() => choose(s.ml)}>
            <span>{s.name}</span>
            <b>{s.ml} ml</b>
          </button>
        ))}
      </div>
      <div className="row">
        <button type="button" className="btn btn-sm" aria-label={`Add ${size} ml`} onClick={() => void changeWater(day, size)}>
          <PlusIcon size={18} /> {size} ml
        </button>
        <button type="button" className="icon-btn" aria-label={`Take away ${size} ml`} disabled={tapped === 0} onClick={() => void changeWater(day, -size)}>
          <MinusIcon />
        </button>
        <p className="small muted grow">{full ? "You are there. More in heat or with sport." : "A guide (DGE). More in heat or with sport."}</p>
      </div>
    </section>
  );
}
