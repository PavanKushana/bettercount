/**
 * NutsHero.tsx - nuts and seeds standing on three plates. The picture on the way into that screen.
 */
import { NutArt } from "./NutArt";

/** The three rows, from the top plate to the bottom one. */
const ROWS = [
  ["almond", "cashew"],
  ["walnut", "pumpkin", "pistachio"],
  ["sunflower", "hazelnut", "chia", "peanut"],
];

export function NutsHero() {
  return (
    <span className="nuts-hero" aria-hidden="true">
      {ROWS.map((row, r) => (
        <span key={r} className="nuts-hero-row">
          {row.map((art) => (
            <NutArt key={art} art={art} size={40} />
          ))}
          <i />
        </span>
      ))}
    </span>
  );
}
