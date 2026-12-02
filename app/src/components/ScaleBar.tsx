/**
 * ScaleBar.tsx - a result on a scale made of plates: every zone has its colour and its words, and the plates rise where
 * you are. The words and numbers stand under the zones, so colour is never the only signal.
 */
import { useEffect, useState } from "react";
import type { Scale } from "../lib/body";

const PLATES = 41;
const PLATES_SMALL = 29;

export function ScaleBar({ scale, label, small }: { scale: Scale; label: string; small?: boolean }) {
  const end = scale.zones[scale.zones.length - 1].to;
  const pct = (v: number) => ((Math.min(Math.max(v, scale.from), end) - scale.from) / (end - scale.from)) * 100;
  // your place starts at the left and slides to where it belongs
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setShown(true), 120);
    return () => window.clearTimeout(t);
  }, []);
  const at = shown ? pct(scale.value) : 0;
  const marker = Math.min(Math.max(at, 11), 89); // the label stays inside the card
  const count = small ? PLATES_SMALL : PLATES;
  const [low, rise, reach] = small ? [8, 9, 9] : [14, 18, 8];
  return (
    <div className={small ? "scale small" : "scale"} role="img" aria-label={label}>
      {!small && (
        <div className="scale-marker" style={{ left: `${marker}%` }}>
          <span>You {scale.marker}</span>
        </div>
      )}
      <div className="scale-bar">
        {Array.from({ length: count }, (_, i) => {
          const place = (i / (count - 1)) * 100;
          const value = scale.from + (place / 100) * (end - scale.from);
          const zone = scale.zones.find((z) => value < z.to) ?? scale.zones[scale.zones.length - 1];
          const inBand = scale.band && value >= scale.band[0] && value <= scale.band[1];
          const near = shown ? Math.exp(-(((place - at) / reach) ** 2)) : 0;
          return (
            <i
              key={i}
              className={`scale-plate tone-${zone.tone}${inBand ? " in-band" : ""}`}
              style={{ height: low + near * rise, transitionDelay: `${i * 8}ms` }}
            />
          );
        })}
        <i className="scale-pin" style={{ left: `${at}%` }} />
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
