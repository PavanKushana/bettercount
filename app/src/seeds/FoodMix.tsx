/**
 * FoodMix.tsx - the big seed head of a food with its legend: how much of its calories comes from which nutrient.
 */
import { SOURCES } from "../lib/sources";
import { text } from "../lib/text";
import type { Nutrients } from "../lib/types";
import { energyMix, SEED_KINDS } from "./mix";
import { FoodPicture, SeedPrint } from "./SeedPrint";

export function FoodMix({ n, foodId }: { n: Nutrients; foodId?: string }) {
  const mix = energyMix(n);
  const total = SEED_KINDS.reduce((s, k) => s + mix[k], 0);
  return (
    <figure className="food-mix">
      <span className="food-mix-picture">
        <SeedPrint n={n} size={128} />
        {foodId && (
          <span className="food-mix-nut">
            <FoodPicture foodId={foodId} n={n} size={56} />
          </span>
        )}
      </span>
      <figcaption>
        <p className="eyebrow">{text.flower.from}</p>
        {total > 0 ? (
          <ul className="food-mix-list">
            {SEED_KINDS.filter((k) => mix[k] / total >= 0.005).map((k) => (
              <li key={k}>
                <i className={`key ${k}`} />
                {text.flower.kinds[k]} <b className="num">{Math.round((mix[k] / total) * 100)}%</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small">{text.flower.noCalories}</p>
        )}
        {mix.other > 0 && <p className="small muted">{text.flower.otherHint}</p>}
        <p className="small muted">
          {text.flower.rule}{" "}
          <a href={SOURCES.euLabel.url} target="_blank" rel="noreferrer">
            {SOURCES.euLabel.short}
          </a>
        </p>
      </figcaption>
    </figure>
  );
}
