/**
 * DietFilterBar.tsx - the All / Vegetarian / Vegan choice with the "No eggs" switch, above food lists.
 * The choice is remembered on this phone, and the library and "add food" use the same one.
 */
import { useState } from "react";
import { getDietFilter, setDietFilter, type DietFilter } from "../lib/diet";
import { text } from "../lib/text";
import { Segmented } from "./ui";

/** The filter and a setter that also remembers it. */
export function useDietFilter(): [DietFilter, (f: DietFilter) => void] {
  const [filter, setFilter] = useState<DietFilter>(getDietFilter);
  return [
    filter,
    (f) => {
      setFilter(f);
      setDietFilter(f);
    },
  ];
}

export function DietFilterBar({ filter, onChange }: { filter: DietFilter; onChange: (f: DietFilter) => void }) {
  return (
    <div className="stack-sm">
      <Segmented
        label={text.filter.label}
        hideLabel
        value={filter.show}
        onChange={(show) => onChange({ ...filter, show })}
        options={[
          { value: "all", label: text.filter.all },
          { value: "vegetarian", label: text.filter.vegetarian },
          { value: "vegan", label: text.filter.vegan },
        ]}
      />
      {filter.show === "vegetarian" && (
        <div className="chips">
          <button
            type="button"
            className="chip"
            aria-pressed={filter.noEggs}
            onClick={() => onChange({ ...filter, noEggs: !filter.noEggs })}
          >
            {text.filter.noEggs}
          </button>
        </div>
      )}
    </div>
  );
}

/** The honest line under a filtered list: how many items the filter hides. */
export function HiddenByFilter({ count }: { count: number }) {
  return count > 0 ? <p className="small muted">{text.filter.hidden(count)}</p> : null;
}
