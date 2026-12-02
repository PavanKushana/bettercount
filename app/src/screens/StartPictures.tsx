/**
 * StartPictures.tsx - something to touch for the questions of the first start:
 *  - AgeSeeds: one seed for every year
 *  - HeightStage: a flower you pull up to your height
 *  - WeightRuler and AgeRuler: rulers made of seeds
 * Every one stands next to a normal box to type in, so nobody has to drag.
 */
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatHeight, formatWeight, kgToLb, lbToKg, type HeightUnit, type WeightUnit } from "../lib/units";
import { SeedRuler } from "../components/SeedRuler";
import { spacingFor } from "../seeds/golden";
import { seedPath } from "../seeds/seedPath";

// ---------- age ----------

const MAX_YEARS = 110;
const AGE_SPACING = spacingFor(MAX_YEARS, 88);
const AGE_PATHS = Array.from({ length: MAX_YEARS }, (_, i) => seedPath(i, AGE_SPACING, 160, 98, 88));
const DECADES = ["seed-protein", "seed-fat", "seed-fiber", "seed-carbs"]; // a new ring colour every ten years

export function AgeSeeds({ age }: { age: number | null }) {
  const years = age !== null && age >= 1 && age <= 120 ? age : 0;
  return (
    <div className="stage">
      <svg viewBox="0 0 320 218" aria-hidden="true">
        {AGE_PATHS.map((d, i) => (
          <path
            key={i}
            d={d}
            className={`age-seed ${DECADES[Math.floor(i / 10) % DECADES.length]}${i < years ? " on" : ""}`}
            style={{ transitionDelay: `${Math.min(i, 60) * 9}ms` }}
          />
        ))}
      </svg>
      <span className="stage-text">{years ? `${years} years, ${years} seeds` : "One seed for every year"}</span>
    </div>
  );
}

export function AgeRuler({ age, onChange }: { age: number | null; onChange: (age: number) => void }) {
  return (
    <SeedRuler
      label="Age ruler" value={age !== null && age >= 18 ? age : null} start={27} min={18} max={100} step={1} bigEvery={10} empty="Drag me"
      text={(v) => `${v} years`} mark={(v) => String(v)} onChange={onChange}
    />
  );
}

// ---------- height ----------

const GROUND = 214;
const PX_PER_CM = 0.86;
const STALK = 206; // where the flower stands
const MIN_CM = 120;
const MAX_CM = 220;

export function HeightStage({ cm, unit, onChange }: { cm: number | null; unit: HeightUnit; onChange: (cm: number) => void }) {
  const [held, setHeld] = useState(false);
  const known = cm !== null && cm >= 50 && cm <= 260;
  const shown = known ? Math.min(Math.max(cm, MIN_CM), MAX_CM) : 150;
  const tall = shown * PX_PER_CM;

  /** The height under a finger. */
  function fromPointer(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const y = ((e.clientY - box.top) / box.height) * 230;
    onChange(Math.round(Math.min(Math.max((GROUND - y) / PX_PER_CM, MIN_CM), MAX_CM)));
  }
  function onKey(e: KeyboardEvent) {
    const steps = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (!steps) return;
    e.preventDefault();
    onChange(Math.min(Math.max((known ? Math.round(cm) : 170) + steps, MIN_CM), MAX_CM));
  }

  return (
    <div
      className={held ? "stage height-stage held" : "stage height-stage"}
      role="slider"
      tabIndex={0}
      aria-label="Height, pull the flower"
      aria-orientation="vertical"
      aria-valuemin={MIN_CM}
      aria-valuemax={MAX_CM}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={known ? formatHeight(cm, unit) : "not chosen yet"}
      onKeyDown={onKey}
      onPointerDown={(e) => {
        setHeld(true);
        e.currentTarget.setPointerCapture?.(e.pointerId);
        fromPointer(e);
      }}
      onPointerMove={(e) => held && fromPointer(e)}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
    >
      <span className="height-read" aria-hidden="true">{known ? formatHeight(cm, unit) : "Pull me up"}</span>
      <svg viewBox="0 0 320 230" aria-hidden="true">
        {/* the measure: a seed every 5 cm, a number every 20 */}
        {Array.from({ length: (MAX_CM - MIN_CM) / 5 + 1 }, (_, i) => {
          const value = MIN_CM + i * 5;
          const y = GROUND - value * PX_PER_CM;
          const big = value % 20 === 0;
          return (
            <g key={value}>
              <ellipse cx={278} cy={y} rx={big ? 8 : 4} ry={big ? 3.6 : 2} fill={value <= shown ? "var(--seed-fiber)" : "var(--socket)"} />
              {big && (
                <text x={300} y={y + 4} textAnchor="middle" fill="var(--on-deep-2)" style={{ font: "600 11px var(--font)" }}>
                  {value}
                </text>
              )}
            </g>
          );
        })}
        <rect x="0" y={GROUND} width="320" height="20" fill="var(--leaf-1)" />
        <g className="grown" style={{ transform: `scaleY(${tall / 100})`, transformOrigin: `${STALK}px ${GROUND}px` }}>
          <rect x={STALK - 4} y={GROUND - 100} width="8" height="100" fill="var(--leaf-2)" />
        </g>
        <g className="grown" style={{ transform: `translateY(${-tall * 0.34}px)` }}>
          <path d={`M${STALK} ${GROUND + 6}c-30 -2 -46 -16 -50 -34c22 0 42 10 50 34Z`} fill="var(--leaf-2)" />
        </g>
        <g className="grown" style={{ transform: `translateY(${-tall * 0.56}px)` }}>
          <path d={`M${STALK} ${GROUND + 6}c30 -2 46 -16 50 -34c-22 0 -42 10 -50 34Z`} fill="var(--leaf-2)" />
        </g>
        <g className="grown" style={{ transform: `translateY(${-tall}px)` }}>
          {Array.from({ length: 13 }, (_, i) => (
            <path
              key={i}
              d={`M${STALK} ${GROUND - 12}c9 -6 11 -16 0 -26c-11 10 -9 20 0 26Z`}
              fill="var(--seed-protein)"
              transform={`rotate(${(i * 360) / 13} ${STALK} ${GROUND})`}
            />
          ))}
          <circle cx={STALK} cy={GROUND} r="18" fill="var(--pollen)" />
          <circle cx={STALK} cy={GROUND} r="11" fill="var(--seed-fat)" opacity="0.6" />
        </g>
      </svg>
    </div>
  );
}

// ---------- weight ----------

export function WeightRuler({ kg, unit, onChange }: { kg: number | null; unit: WeightUnit; onChange: (kg: number) => void }) {
  if (unit === "kg") {
    return (
      <SeedRuler
        label="Weight ruler" value={kg} start={70} min={35} max={220} step={0.5} bigEvery={10} empty="Drag me"
        text={(v) => formatWeight(v, "kg")} mark={(v) => String(v)} onChange={onChange}
      />
    );
  }
  return (
    <SeedRuler
      label="Weight ruler" value={kg === null ? null : Math.round(kgToLb(kg))} start={154} min={77} max={485} step={1} bigEvery={10} empty="Drag me"
      text={(v) => formatWeight(lbToKg(v), unit)} mark={(v) => String(v)} onChange={(v) => onChange(lbToKg(v))}
    />
  );
}
