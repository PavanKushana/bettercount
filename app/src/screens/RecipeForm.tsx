/**
 * RecipeForm.tsx - make your own dish: pick ingredients with grams, say how many servings the pot makes.
 * The nutrition per serving is worked out live while you type.
 *
 * "Make my version" of a built-in dish opens this form pre-filled, so you can change it to how you cook.
 */
import { useMemo, useState } from "react";
import { newId, saveCustomRecipe } from "../db";
import { baseUnit, foodSubtitle } from "../lib/amount";
import { fmtInt } from "../lib/format";
import { recipeNutrition } from "../lib/nutrition";
import { searchItems } from "../lib/search";
import { text } from "../lib/text";
import type { Recipe } from "../lib/types";
import { useAppData } from "../state/AppData";
import { TrashIcon } from "../components/Icons";
import { MacroLine, NumberField } from "../components/ui";
import { FoodPicture } from "../pictures/FoodStack";

interface RecipeFormProps {
  initial?: Recipe; // your dish to edit, or a built-in dish to copy
  copyOf?: boolean; // true = save as a new dish based on `initial`
  onSaved: (recipe: Recipe) => void;
}

/** The dish form; the caller puts it inside a Sheet. */
export function RecipeForm({ initial, copyOf, onSaved }: RecipeFormProps) {
  const { catalog } = useAppData();
  const [name, setName] = useState(initial ? (copyOf ? `${initial.name} (my version)` : initial.name) : "");
  const [servings, setServings] = useState<number | null>(initial?.servings ?? 1);
  const [servingLabel, setServingLabel] = useState(initial?.servingLabel ?? "bowl");
  const [note, setNote] = useState(initial?.note ?? "");
  const [ingredients, setIngredients] = useState<{ foodId: string; grams: number | null }[]>(
    initial?.ingredients.map((i) => ({ ...i })) ?? [],
  );
  const [query, setQuery] = useState("");
  const [tried, setTried] = useState(false);

  const matches = useMemo(() => (query.trim() ? searchItems(catalog.foods, query, 8) : []), [catalog.foods, query]);

  const draft: Recipe = {
    id: "draft",
    name,
    aliases: [],
    servings: servings ?? 1,
    servingLabel,
    note,
    ingredients: ingredients.map((i) => ({ foodId: i.foodId, grams: i.grams ?? 0 })),
  };
  const perServing = recipeNutrition(draft, catalog.foodsById).perServing;

  const errors: string[] = [];
  if (!name.trim()) errors.push("Give the dish a name.");
  if (servings === null || servings <= 0) errors.push("Servings must be more than 0.");
  if (!servingLabel.trim()) errors.push('Say what one serving is, for example "bowl".');
  if (ingredients.length === 0) errors.push("Add at least one ingredient.");
  if (ingredients.some((i) => i.grams === null || i.grams <= 0)) errors.push("Every ingredient needs grams.");

  /** Saves as your dish. Editing keeps the id; a copy gets a new one. */
  async function save() {
    setTried(true);
    if (errors.length > 0) return;
    const keepId = initial && !copyOf && initial.id.startsWith("myr-");
    const recipe: Recipe = {
      ...draft,
      id: keepId ? initial.id : `myr-${newId()}`,
      name: name.trim(),
      servingLabel: servingLabel.trim(),
      aliases: initial?.aliases ?? [],
      basedOn: copyOf ? initial?.id : initial?.basedOn,
    };
    await saveCustomRecipe(recipe);
    onSaved(recipe);
  }

  return (
    <form
      className="stack"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <label className="field">
        <span>Name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. My lentil soup" />
      </label>
      <div className="grid-2">
        <NumberField label="The pot makes" unit="servings" value={servings} onChange={setServings} />
        <label className="field">
          <span>One serving is a</span>
          <input className="input" value={servingLabel} onChange={(e) => setServingLabel(e.target.value)} placeholder="bowl" />
        </label>
      </div>

      <div className="card flat stack">
        <div>
          <h3 className="h3">Ingredients (raw weight for the whole pot)</h3>
          <p className="small muted">Cooking changes the water, not the nutrients, so raw grams are right.</p>
        </div>
        {ingredients.length === 0 && <p className="empty">No ingredients yet. Search below to add.</p>}
        {ingredients.map((ing, i) => {
          const food = catalog.foodsById.get(ing.foodId);
          return (
            <div className="row" key={`${ing.foodId}-${i}`}>
              <span className="grow small">
                <b>{food?.name ?? "Deleted food"}</b>
                {food && ing.grams ? <span className="muted"> · {fmtInt((food.per100g.kcal * ing.grams) / 100)} kcal</span> : null}
              </span>
              <div style={{ width: 112 }}>
                <NumberField
                  label={food?.base === "ml" ? text.millilitres : text.grams}
                  unit={food ? baseUnit(food) : "g"}
                  value={ing.grams}
                  onChange={(v) => setIngredients((old) => old.map((x, j) => (j === i ? { ...x, grams: v } : x)))}
                />
              </div>
              <button type="button" className="icon-btn" aria-label={`Remove ${food?.name ?? "ingredient"}`} onClick={() => setIngredients((old) => old.filter((_, j) => j !== i))}>
                <TrashIcon size={20} />
              </button>
            </div>
          );
        })}
        <label className="field">
          <span>Add an ingredient</span>
          <input className="input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search: lentils, rice, oil..." />
        </label>
        {matches.length > 0 && (
          <ul className="list">
            {matches.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  className="list-row"
                  onClick={() => {
                    setIngredients((old) => [...old, { foodId: f.id, grams: 100 }]);
                    setQuery("");
                  }}
                >
                  <FoodPicture foodId={f.id} n={f.per100g} />
                  <span className="grow">
                    <span className="title">{f.name}</span>
                    <span className="sub line">{foodSubtitle(f)}</span>
                  </span>
                  <span className="end small">Add</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card stack-sm">
        <h3 className="h3">One {servingLabel || "serving"}</h3>
        <MacroLine n={perServing} />
      </div>

      <label className="field">
        <span>Note (optional)</span>
        <textarea className="input" style={{ minHeight: 80, paddingTop: 10 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="How you cook it, what changes" />
      </label>

      {tried && errors.length > 0 && (
        <div className="note block" role="alert">
          <span>
            {errors.map((e) => (
              <span key={e} style={{ display: "block" }}>
                {e}
              </span>
            ))}
          </span>
        </div>
      )}
      <button type="submit" className="btn btn-primary btn-block">
        {initial && !copyOf ? "Save changes" : "Save dish"}
      </button>
    </form>
  );
}
