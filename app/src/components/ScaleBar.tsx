/**
 * ScaleBar.tsx - a result on a scale made of seeds: every zone has its colour and its words, and your own seed rolls
 * to its place. The words and numbers stand under the zones, so colour is never the only signal.
 */
import { useEffect, useState } from "react";
import type { Scale } from "../lib/body";

const SEEDS = 41;
const SEEDS_SMALL = 29;

export function ScaleBar({ scale, label, small }: { scale: Scale; label: string; small?: boolean }) {
  const end = scale.zones[scale.zones.length - 1].to;
  const pct = (v: number) => ((Math.min(Math.max(v, scale.from), end) - scale.from) / (end - scale.from)) * 100;
  // your seed starts at the left and rolls to its place
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setShown(true), 120);
    return () => window.clearTimeout(t);
  }, []);
  const at = shown ? pct(scale.value) : 0;
  const marker = Math.min(Math.max(at, 11), 89); // the label stays inside the card
  const count = small ? SEEDS_SMALL : SEEDS;
  return (
    <div className={small ? "scale small" : "scale"} role="img" aria-label={label}>
      {!small && (
        <div className="scale-marker" style={{ left: `${marker}%` }}>
          <span>You {scale.marker}</span>
        </div>
      )}
      <div className="scale-bar">
        {Array.from({ length: count }, (_, i) => {
          const value = scale.from + (i / (count - 1)) * (end - scale.from);
          const zone = scale.zones.find((z) => value < z.to) ?? scale.zones[scale.zones.length - 1];
          const inBand = scale.band && value >= scale.band[0] && value <= scale.band[1];
          const wave = Math.sin((i / (count - 1)) * Math.PI * 3) * (small ? 2 : 3.5);
          return (
            <i
              key={i}
              className={`scale-seed tone-${zone.tone}${inBand ? " in-band" : ""}`}
              style={{ transform: shown ? `translateY(${wave}px) rotate(${wave * 5}deg)` : `translateY(14px) scale(0.3)`, transitionDelay: `${i * 9}ms` }}
            />
          );
        })}
        <i className={shown ? "scale-pin rolling" : "scale-pin"} style={{ left: `${at}%` }} />
      </div>
      {!small && (
        <div className="scale-labels">
          {scale.zones.map((z, i) => (
            <span key={z.to} style={{ flexGrow: Math.round((z.to - (i === 0 ? scale.from : scale.zones[i - 1].to)) * 1000) }}>
              {z.label}
              {z.range && <small>{z.range}</small>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
