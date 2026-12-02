/**
 * FoodForm.tsx - type in a food from its pack label, or change one (yours or a built-in one).
 *
 *  - New food: the label can be "per 100 g" or, for drinks, "per 100 ml".
 *  - Built-in food: only what you change is saved; the original stays and Reset brings it back (lib/foodEdits.ts).
 *    Built-in liquids can be typed in per 100 ml too, because their weight per ml is known.
 *
 * The checks (which fields are required, what is impossible) are in lib/foodForm.ts, all words in lib/text.ts.
 */
import { useState } from "react";
import { newId, resetFood, saveCustomFood, saveFoodEdit } from "../db";
import type { BaseUnit } from "../lib/amount";
import { GRAMS, ML, plainUnits } from "../lib/amount";
import { originalFood } from "../lib/catalog";
import { CATEGORY_IDS, categoryOf } from "../lib/categories";
import { DIETS } from "../lib/diet";
import { changesBetween } from "../lib/foodEdits";
import { checkFoodValues, FIELD_UNIT, fromFormValues, MICRO_FIELD_KEYS, REQUIRED_KEYS, toFormValues, type NumKey } from "../lib/foodForm";
import { text } from "../lib/text";
import type { Diet, Food, Portion } from "../lib/types";
import { PlusIcon, TrashIcon } from "../components/Icons";
import { NumberField, Segmented } from "../components/ui";

const T = text.form;

interface FoodFormProps {
  initial?: Food;
  initialName?: string;
  onSaved: (food: Food) => void;
}

/** The form itself; the caller puts it inside a Sheet. */
export function FoodForm({ initial, initialName, onSaved }: FoodFormProps) {
  const original = initial ? originalFood(initial.id) : undefined; // only for built-in foods

  // Which column of the label: free for a new food, switchable for built-in liquids, fixed for the rest
  const units: BaseUnit[] = initial ? plainUnits(initial) : [GRAMS, ML];
  const [unit, setUnit] = useState<BaseUnit>(units[0]);
  /** Grams in 1 ml when the boxes show "per 100 ml" of a food that is stored per 100 g, otherwise 1. */
  const factorFor = (u: BaseUnit) => (initial?.gramsPerMl && u === ML ? initial.gramsPerMl : 1);

  const [name, setName] = useState(initial?.name ?? initialName ?? "");
  const [brand, setBrand] = useState(initial?.brand ?? "");
  const [category, setCategory] = useState<string>(categoryOf(initial?.category ?? "other"));
  const [diet, setDiet] = useState<Diet>(initial?.diet ?? "unknown");
  const [aliases, setAliases] = useState(initial?.aliases.join(", ") ?? "");
  const [barcode, setBarcode] = useState(initial?.barcode ?? "");
  const [values, setValues] = useState(() => toFormValues(initial?.per100g, factorFor(units[0])));
  const [portions, setPortions] = useState<{ label: string; amount: number | null }[]>(
    initial?.portions.map(([label, amount]) => ({ label, amount })) ?? [],
  );
  const [tried, setTried] = useState(false);

  const before = initial ? toFormValues(initial.per100g, factorFor(unit)) : undefined;
  const check = checkFoodValues(name, values, { unit, before });
  const portionErrors = portions.some((p) => !p.label.trim() || p.amount === null || p.amount <= 0);
  /** Portions are always in the unit the food is stored in. */
  const portionUnit = initial ? (initial.base ?? GRAMS) : unit;

  /** Updates one number. */
  const setValue = (key: NumKey, v: number | null) => setValues((old) => ({ ...old, [key]: v }));

  /** Changes the label column. For a built-in liquid the numbers are converted; for a new food they stay as typed. */
  function changeUnit(next: BaseUnit) {
    if (initial) setValues((old) => toFormValues(fromFormValues(old, initial.per100g, factorFor(unit)), factorFor(next)));
    setUnit(next);
  }

  /** Saves: a new food, your own food, or only the differences to a built-in food. */
  async function save() {
    setTried(true);
    if (check.errors.length > 0 || portionErrors) return;
    const { edited: _edited, ...before } = initial ?? { edited: undefined };
    const food: Food = {
      ...before,
      id: initial?.id ?? `my-${newId()}`,
      name: name.trim(),
      brand: brand.trim() || undefined,
      category,
      diet,
      aliases: aliases.split(",").map((a) => a.trim()).filter(Boolean),
      barcode: barcode.trim() || undefined,
      source: initial?.source ?? { type: "custom" },
      per100g: fromFormValues(values, initial?.per100g, factorFor(unit)),
      portions: portions.map((p) => [p.label.trim(), p.amount ?? 0] as Portion),
    };
    if (!initial && unit === ML) food.base = ML;
    if (original) {
      const changes = changesBetween(original, food);
      if (changes) await saveFoodEdit(food.id, changes);
      else await resetFood(food.id); // everything typed back to the original
    } else {
      await saveCustomFood(food);
    }
    onSaved(food);
  }

  /** One number box. "optional" is written into the label, so it is clear before typing. */
  const box = (key: NumKey, optional = false) => (
    <NumberField
      key={key}
      label={optional ? T.optional(text.nutrients[key]) : text.nutrients[key]}
      unit={FIELD_UNIT[key]}
      value={values[key]}
      onChange={(v) => setValue(key, v)}
    />
  );

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      noValidate
    >
      {original && <p className="note">{T.originalKept}</p>}
      <label className="field">
        <span>{T.name}</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={T.namePlaceholder} data-autofocus={initial ? undefined : "true"} />
      </label>
      <label className="field">
        <span>{T.brand}</span>
        <input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} />
      </label>
      <label className="field">
        <span>{T.category}</span>
        <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORY_IDS.map((c) => (
            <option key={c} value={c}>
              {text.categories[c]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{text.dietField}</span>
        <select className="select" value={diet} onChange={(e) => setDiet(e.target.value as Diet)}>
          {DIETS.map((d) => (
            <option key={d} value={d}>
              {text.diets[d]}
            </option>
          ))}
        </select>
      </label>

      <div className="card flat stack">
        {units.length > 1 && (
          <Segmented
            label={T.basis}
            value={unit}
            onChange={changeUnit}
            options={units.map((u) => ({ value: u, label: text.per100(u) }))}
          />
        )}
        <div>
          <h3 className="h3">{text.per100(unit)}</h3>
          <p className="small muted">{T.labelHint(unit)}</p>
        </div>
        <div className="grid-2">{REQUIRED_KEYS.map((k) => box(k))}</div>
        {box("fiber", true)}
        <p className="small muted">{T.fibreHint}</p>
      </div>

      <div className="card flat stack">
        <div>
          <h3 className="h3">{T.portions}</h3>
          <p className="small muted">{T.portionsHint(portionUnit)}</p>
        </div>
        {portions.map((p, i) => (
          <div className="row" key={i}>
            <label className="field grow">
              <span className="sr-only">{T.portionName}</span>
              <input
                className="input"
                value={p.label}
                placeholder={T.portionPlaceholder(portionUnit)}
                onChange={(e) => setPortions((old) => old.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
              />
            </label>
            <div style={{ width: 120 }}>
              <NumberField
                label={T.amount}
                unit={portionUnit}
                value={p.amount}
                onChange={(v) => setPortions((old) => old.map((x, j) => (j === i ? { ...x, amount: v } : x)))}
              />
            </div>
            <button type="button" className="icon-btn" aria-label={T.removePortion} onClick={() => setPortions((old) => old.filter((_, j) => j !== i))}>
              <TrashIcon size={20} />
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-sm" onClick={() => setPortions((old) => [...old, { label: "", amount: null }])}>
          <PlusIcon size={18} /> {T.addPortion}
        </button>
      </div>

      <details>
        <summary>{T.micros}</summary>
        <div className="stack-sm" style={{ marginTop: 8 }}>
          <p className="small muted">{T.microsHint(unit)}</p>
          <div className="grid-2">{MICRO_FIELD_KEYS.map((k) => box(k))}</div>
        </div>
      </details>

      <details>
        <summary>{T.more}</summary>
        <div className="stack" style={{ marginTop: 8 }}>
          <label className="field">
            <span>{T.aliases}</span>
            <input className="input" value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder={T.aliasesPlaceholder} />
          </label>
          <label className="field">
            <span>{T.barcode}</span>
            <input className="input" inputMode="numeric" value={barcode} onChange={(e) => setBarcode(e.target.value.replace(/\D/g, ""))} />
          </label>
        </div>
      </details>

      {tried && (check.errors.length > 0 || portionErrors) && (
        <div className="note block" role="alert">
          <span>
            {check.errors.map((e) => (
              <span key={e} style={{ display: "block" }}>
                {e}
              </span>
            ))}
            {portionErrors && <span style={{ display: "block" }}>{text.errors.portions}</span>}
          </span>
        </div>
      )}
      {check.warning && <div className="note warn">{check.warning}</div>}

      <button type="submit" className="btn btn-primary btn-block">
        {initial ? T.saveChanges : T.saveNew}
      </button>
    </form>
  );
}
