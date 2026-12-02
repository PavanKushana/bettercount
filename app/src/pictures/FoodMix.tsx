/**
 * FoodMix.tsx - the big stack of a food with its legend: how much of its calories comes from which nutrient.
 */
import { energyMix, KINDS } from "../figure/mix";
import { SOURCES } from "../lib/sources";
import { text } from "../lib/text";
import type { Nutrients } from "../lib/types";
import { FoodPicture, FoodStack } from "./FoodStack";

export function FoodMix({ n, foodId }: { n: Nutrients; foodId?: string }) {
  const mix = energyMix(n);
  const total = KINDS.reduce((s, k) => s + mix[k], 0);
  return (
    <figure className="food-mix">
      <span className="food-mix-picture">
        <FoodStack n={n} size={124} />
        {foodId && (
          <span className="food-mix-nut">
            <FoodPicture foodId={foodId} n={n} size={56} />
          </span>
        )}
      </span>
      <figcaption>
        <p className="eyebrow">{text.slices.from}</p>
        {total > 0 ? (
          <ul className="food-mix-list">
            {KINDS.filter((k) => mix[k] / total >= 0.005).map((k) => (
              <li key={k}>
                <i className={`key ${k}`} />
                {text.slices.kinds[k]} <b className="num">{Math.round((mix[k] / total) * 100)}%</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small">{text.slices.noCalories}</p>
        )}
        {mix.other > 0 && <p className="small muted">{text.slices.otherHint}</p>}
        <p className="small muted">
          {text.slices.rule}{" "}
          <a href={SOURCES.euLabel.url} target="_blank" rel="noreferrer">
            {SOURCES.euLabel.short}
          </a>
        </p>
      </figcaption>
    </figure>
  );
}
