/**
 * FoodForm.tsx - type in a food from its pack label ("per 100 g" column), or edit one of yours.
 *
 * Checks before saving: name present, numbers not negative, the grams per 100 g can not add up to
 * more than 100 g, and a soft check that the calories match the label maths
 * (protein x 4 + carbs x 4 + fat x 9 + fibre x 2). The soft check only warns: labels round their numbers.
 * Vitamins and minerals (iron, calcium, B12, vitamin D) are optional: most packs do not list them.
 */
import { useState } from "react";
import { newId, saveCustomFood } from "../db";
import { FOOD_CATEGORIES } from "../lib/catalog";
import type { Food, Nutrients, Portion } from "../lib/types";
import { PlusIcon, TrashIcon } from "../components/Icons";
import { NumberField } from "../components/ui";

type NumKey = keyof Nutrients;

const REQUIRED: { key: NumKey; label: string; unit: string }[] = [
  { key: "kcal", label: "Energy", unit: "kcal" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "carbs", label: "Carbohydrate", unit: "g" },
  { key: "fat", label: "Fat", unit: "g" },
  { key: "fiber", label: "Fibre", unit: "g" },
];
const OPTIONAL: { key: NumKey; label: string; unit: string }[] = [
  { key: "sugar", label: "of which sugars", unit: "g" },
  { key: "satFat", label: "of which saturates", unit: "g" },
  { key: "salt", label: "Salt", unit: "g" },
];
/** Per 100 g too. Only some packs list them (fortified plant milk, cereals); empty = not known. */
const MICRO_FIELDS: { key: NumKey; label: string; unit: string }[] = [
  { key: "iron", label: "Iron", unit: "mg" },
  { key: "calcium", label: "Calcium", unit: "mg" },
  { key: "b12", label: "Vitamin B12", unit: "µg" },
  { key: "vitD", label: "Vitamin D", unit: "µg" },
];

/** Turns saved per-100 g values into form values: every box present, empty (null) when not known. */
function toFormValues(n: Nutrients | undefined): Record<NumKey, number | null> {
  return {
    kcal: n?.kcal ?? null,
    protein: n?.protein ?? null,
    carbs: n?.carbs ?? null,
    fat: n?.fat ?? null,
    fiber: n?.fiber ?? null,
    sugar: n?.sugar ?? null,
    satFat: n?.satFat ?? null,
    salt: n?.salt ?? null,
    iron: n?.iron ?? null,
    calcium: n?.calcium ?? null,
    b12: n?.b12 ?? null,
    vitD: n?.vitD ?? null,
  };
}

/**
 * Checks the typed values. Returns hard errors (block saving) and a soft warning.
 * A missing key (undefined) is treated like an empty box (null), so callers may leave out optional ones.
 */
export function checkFoodValues(name: string, v: Partial<Record<NumKey, number | null>>): { errors: string[]; warning: string | null } {
  const errors: string[] = [];
  if (!name.trim()) errors.push("Give the food a name.");
  for (const r of REQUIRED) {
    const x = v[r.key];
    if (x === null || x === undefined) errors.push(`${r.label} is missing (type 0 if the label says 0).`);
    else if (x < 0) errors.push(`${r.label} can not be negative.`);
  }
  for (const o of [...OPTIONAL, ...MICRO_FIELDS]) {
    const x = v[o.key];
    if (x !== null && x !== undefined && x < 0) errors.push(`${o.label} can not be negative.`);
  }
  const grams = (v.protein ?? 0) + (v.carbs ?? 0) + (v.fat ?? 0) + (v.fiber ?? 0) + (v.salt ?? 0);
  if (grams > 100.5) errors.push("Protein, carbs, fat, fibre and salt add up to more than 100 g per 100 g.");
  if ((v.kcal ?? 0) > 900) errors.push("More than 900 kcal per 100 g is not possible (pure fat is about 900).");
  if (v.sugar != null && v.carbs != null && v.sugar > v.carbs + 0.05) errors.push("Sugars are part of carbohydrate, so they can not be more.");
  if (v.satFat != null && v.fat != null && v.satFat > v.fat + 0.05) errors.push("Saturates are part of fat, so they can not be more.");

  let warning: string | null = null;
  if (errors.length === 0 && v.kcal != null) {
    const fromParts = (v.protein ?? 0) * 4 + (v.carbs ?? 0) * 4 + (v.fat ?? 0) * 9 + (v.fiber ?? 0) * 2;
    if (Math.abs(fromParts - v.kcal) > Math.max(25, v.kcal * 0.15)) {
      warning = `The label maths gives about ${Math.round(fromParts)} kcal, you typed ${Math.round(v.kcal)}. Worth a second look (drinks with alcohol are the exception).`;
    }
  }
  return { errors, warning };
}

interface FoodFormProps {
  initial?: Food;
  initialName?: string;
  onSaved: (food: Food) => void;
}

/** The form itself; the caller puts it inside a Sheet. */
export function FoodForm({ initial, initialName, onSaved }: FoodFormProps) {
  const [name, setName] = useState(initial?.name ?? initialName ?? "");
  const [brand, setBrand] = useState(initial?.brand ?? "");
  const [category, setCategory] = useState(initial?.category ?? "My foods");
  const [aliases, setAliases] = useState(initial?.aliases.join(", ") ?? "");
  const [barcode, setBarcode] = useState(initial?.barcode ?? "");
  const [values, setValues] = useState<Record<NumKey, number | null>>(() => toFormValues(initial?.per100g));
  const [portions, setPortions] = useState<{ label: string; grams: number | null }[]>(
    initial?.portions.map(([label, grams]) => ({ label, grams })) ?? [],
  );
  const [tried, setTried] = useState(false);
  const check = checkFoodValues(name, values);
  const portionErrors = portions.some((p) => !p.label.trim() || p.grams === null || p.grams <= 0);

  /** Updates one number. */
  const setValue = (key: NumKey, v: number | null) => setValues((old) => ({ ...old, [key]: v }));

  /** Saves the food (new id for a new food, same id when editing). */
  async function save() {
    setTried(true);
    if (check.errors.length > 0 || portionErrors) return;
    const n = (k: NumKey) => values[k] ?? 0;
    const food: Food = {
      id: initial?.id ?? `my-${newId()}`,
      name: name.trim(),
      brand: brand.trim() || undefined,
      category,
      aliases: aliases.split(",").map((a) => a.trim()).filter(Boolean),
      barcode: barcode.trim() || undefined,
      source: { type: "custom" },
      per100g: {
        kcal: n("kcal"),
        protein: n("protein"),
        carbs: n("carbs"),
        fat: n("fat"),
        fiber: n("fiber"),
        sugar: values.sugar,
        satFat: values.satFat,
        salt: values.salt,
        iron: values.iron,
        calcium: values.calcium,
        b12: values.b12,
        vitD: values.vitD,
      },
      portions: portions.map((p) => [p.label.trim(), p.grams ?? 0] as Portion),
    };
    await saveCustomFood(food);
    onSaved(food);
  }

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      noValidate
    >
      <label className="field">
        <span>Name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Haferflocken (Aldi)" data-autofocus="true" />
      </label>
      <div className="grid-2">
        <label className="field">
          <span>Brand (optional)</span>
          <input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} />
        </label>
        <label className="field">
          <span>Category</span>
          <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
            {FOOD_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="card flat stack">
        <div>
          <h3 className="h3">Per 100 g</h3>
          <p className="small muted">Copy the "per 100 g" column from the pack label.</p>
        </div>
        <div className="grid-2">
          {REQUIRED.map((r) => (
            <NumberField key={r.key} label={r.label} unit={r.unit} value={values[r.key]} onChange={(v) => setValue(r.key, v)} />
          ))}
        </div>
        <div className="grid-2">
          {OPTIONAL.map((o) => (
            <NumberField key={o.key} label={`${o.label} (optional)`} unit={o.unit} value={values[o.key]} onChange={(v) => setValue(o.key, v)} />
          ))}
        </div>
      </div>

      <div className="card flat stack">
        <div>
          <h3 className="h3">Portions (optional)</h3>
          <p className="small muted">Sizes you use, like "1 slice" = 25 g. Makes logging faster.</p>
        </div>
        {portions.map((p, i) => (
          <div className="row" key={i}>
            <label className="field grow">
              <span className="sr-only">Portion name</span>
              <input
                className="input"
                value={p.label}
                placeholder="1 slice"
                onChange={(e) => setPortions((old) => old.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
              />
            </label>
            <div style={{ width: 120 }}>
              <NumberField
                label="Grams"
                unit="g"
                value={p.grams}
                onChange={(v) => setPortions((old) => old.map((x, j) => (j === i ? { ...x, grams: v } : x)))}
              />
            </div>
            <button type="button" className="icon-btn" aria-label="Remove portion" onClick={() => setPortions((old) => old.filter((_, j) => j !== i))}>
              <TrashIcon size={20} />
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-sm" onClick={() => setPortions((old) => [...old, { label: "", grams: null }])}>
          <PlusIcon size={18} /> Add a portion
        </button>
      </div>

      <details>
        <summary>Vitamins and minerals (optional)</summary>
        <div className="stack-sm" style={{ marginTop: 8 }}>
          <p className="small muted">Per 100 g, only if the pack lists them. Vitamin D in µg (1 µg = 40 IU).</p>
          <div className="grid-2">
            {MICRO_FIELDS.map((m) => (
              <NumberField key={m.key} label={m.label} unit={m.unit} value={values[m.key]} onChange={(v) => setValue(m.key, v)} />
            ))}
          </div>
        </div>
      </details>

      <details>
        <summary>More (search words, barcode)</summary>
        <div className="stack" style={{ marginTop: 8 }}>
          <label className="field">
            <span>Other names for search, separated by commas</span>
            <input className="input" value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="oats, haferflocken" />
          </label>
          <label className="field">
            <span>Barcode (optional)</span>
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
            {portionErrors && <span style={{ display: "block" }}>Every portion needs a name and grams.</span>}
          </span>
        </div>
      )}
      {check.warning && <div className="note warn">{check.warning}</div>}

      <button type="submit" className="btn btn-primary btn-block">
        {initial ? "Save changes" : "Save food"}
      </button>
    </form>
  );
}
