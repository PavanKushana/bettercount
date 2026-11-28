/**
 * Library.tsx - "Dishes & foods": browse the 22 home dishes and 120 foods, see where every number comes from,
 * and create, edit or delete your own foods and dishes.
 */
import { useMemo, useState } from "react";
import { deleteCustomFood, deleteCustomRecipe, dishesUsingFood } from "../db";
import { FOOD_CATEGORIES, isCustomId, type RecipeWithNutrition } from "../lib/catalog";
import { mealForTime, todayKey } from "../lib/dates";
import { fmtG, fmtInt } from "../lib/format";
import { fmtMicro, MICRO_INFO, MICRO_KEYS } from "../lib/micros";
import { nutrientsForGrams } from "../lib/nutrition";
import { searchItems } from "../lib/search";
import type { Food, Nutrients, Recipe } from "../lib/types";
import { useAppData } from "../state/AppData";
import { FavouriteButton } from "../components/FavouriteButton";
import { PlusIcon, SearchIcon } from "../components/Icons";
import { MacroLine, Segmented, Sheet } from "../components/ui";
import { FoodForm } from "./FoodForm";
import { AddFoodSheet } from "./LogSheets";
import { RecipeForm } from "./RecipeForm";

type Tab = "dishes" | "foods" | "mine";
type Editor = { type: "food"; food?: Food } | { type: "recipe"; recipe?: Recipe; copyOf?: boolean };

export function Library() {
  const { catalog, showToast } = useAppData();
  const [tab, setTab] = useState<Tab>("dishes");
  const [query, setQuery] = useState("");
  const [openRecipeId, setOpenRecipeId] = useState<string | null>(null);
  const [openFoodId, setOpenFoodId] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [logId, setLogId] = useState<string | null>(null);

  const recipes = useMemo(() => (query.trim() ? searchItems(catalog.recipes, query) : catalog.recipes), [catalog.recipes, query]);
  const foods = useMemo(() => (query.trim() ? searchItems(catalog.foods, query) : catalog.foods), [catalog.foods, query]);
  const myFoods = foods.filter((f) => isCustomId(f.id));
  const myRecipes = recipes.filter((r) => isCustomId(r.id));

  const openRecipe = openRecipeId ? catalog.recipesById.get(openRecipeId) : undefined;
  const openFood = openFoodId ? catalog.foodsById.get(openFoodId) : undefined;

  /** Deletes one of your foods, unless one of your dishes still uses it. */
  async function removeFood(food: Food) {
    const usedIn = await dishesUsingFood(food.id);
    if (usedIn.length > 0) {
      window.alert(`"${food.name}" is used in: ${usedIn.join(", ")}. Remove it from those dishes first.`);
      return;
    }
    if (!window.confirm(`Delete "${food.name}"? Days you already logged keep their numbers.`)) return;
    await deleteCustomFood(food.id);
    setOpenFoodId(null);
    showToast(`Deleted ${food.name}`);
  }

  /** Deletes one of your dishes. */
  async function removeRecipe(recipe: Recipe) {
    if (!window.confirm(`Delete "${recipe.name}"? Days you already logged keep their numbers.`)) return;
    await deleteCustomRecipe(recipe.id);
    setOpenRecipeId(null);
    showToast(`Deleted ${recipe.name}`);
  }

  return (
    <div className="screen">
      <header className="screen-header">
        <h1 className="h1">Dishes & foods</h1>
      </header>
      <Segmented
        label="Show"
        hideLabel
        value={tab}
        onChange={setTab}
        options={[
          { value: "dishes", label: "Home dishes" },
          { value: "foods", label: "Foods" },
          { value: "mine", label: "Mine" },
        ]}
      />
      <label className="input-wrap">
        <span className="sr-only">Search</span>
        <input className="input" type="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
        <span className="unit">
          <SearchIcon size={20} />
        </span>
      </label>

      {tab === "dishes" && <RecipeList recipes={recipes} onOpen={setOpenRecipeId} />}

      {tab === "foods" &&
        (query.trim() ? (
          <FoodList foods={foods} onOpen={setOpenFoodId} />
        ) : (
          FOOD_CATEGORIES.map((cat) => {
            const inCat = foods.filter((f) => f.category === cat);
            if (inCat.length === 0) return null;
            return (
              <section key={cat} className="card stack-sm">
                <h2 className="eyebrow">{cat}</h2>
                <FoodList foods={inCat} onOpen={setOpenFoodId} />
              </section>
            );
          })
        ))}

      {tab === "mine" && (
        <>
          <div className="grid-2">
            <button type="button" className="btn" onClick={() => setEditor({ type: "food" })}>
              <PlusIcon size={18} /> New food
            </button>
            <button type="button" className="btn" onClick={() => setEditor({ type: "recipe" })}>
              <PlusIcon size={18} /> New dish
            </button>
          </div>
          <section className="card stack-sm">
            <h2 className="eyebrow">My dishes</h2>
            {myRecipes.length ? <RecipeList recipes={myRecipes} onOpen={setOpenRecipeId} bare /> : <p className="empty">None yet. Tip: open a home dish and tap "Make my version".</p>}
          </section>
          <section className="card stack-sm">
            <h2 className="eyebrow">My foods</h2>
            {myFoods.length ? <FoodList foods={myFoods} onOpen={setOpenFoodId} /> : <p className="empty">None yet. Add packs you buy often, from the label.</p>}
          </section>
        </>
      )}

      {openRecipe && (
        <RecipeDetail
          recipe={openRecipe}
          onClose={() => setOpenRecipeId(null)}
          onLog={() => {
            setOpenRecipeId(null);
            setLogId(openRecipe.id);
          }}
          onCopy={() => {
            setOpenRecipeId(null);
            setEditor({ type: "recipe", recipe: openRecipe, copyOf: true });
          }}
          onEdit={() => {
            setOpenRecipeId(null);
            setEditor({ type: "recipe", recipe: openRecipe });
          }}
          onDelete={() => void removeRecipe(openRecipe)}
        />
      )}
      {openFood && (
        <FoodDetail
          food={openFood}
          onClose={() => setOpenFoodId(null)}
          onLog={() => {
            setOpenFoodId(null);
            setLogId(openFood.id);
          }}
          onEdit={() => {
            setOpenFoodId(null);
            setEditor({ type: "food", food: openFood });
          }}
          onDelete={() => void removeFood(openFood)}
        />
      )}
      {editor?.type === "food" && (
        <Sheet title={editor.food ? "Edit food" : "New food"} onClose={() => setEditor(null)} tall>
          <FoodForm
            initial={editor.food}
            onSaved={(f) => {
              setEditor(null);
              showToast(`Saved ${f.name}`);
            }}
          />
        </Sheet>
      )}
      {editor?.type === "recipe" && (
        <Sheet title={editor.copyOf ? "My version" : editor.recipe ? "Edit dish" : "New dish"} onClose={() => setEditor(null)} tall>
          <RecipeForm
            initial={editor.recipe}
            copyOf={editor.copyOf}
            onSaved={(r) => {
              setEditor(null);
              setTab("mine");
              showToast(`Saved ${r.name}`);
            }}
          />
        </Sheet>
      )}
      {logId && <AddFoodSheet day={todayKey()} initialMeal={mealForTime()} preselectId={logId} onClose={() => setLogId(null)} />}
    </div>
  );
}

/** List of dishes with kcal and protein per serving. */
function RecipeList({ recipes, onOpen, bare }: { recipes: RecipeWithNutrition[]; onOpen: (id: string) => void; bare?: boolean }) {
  if (recipes.length === 0) return <p className="empty">Nothing found.</p>;
  const list = (
    <ul className="list">
      {recipes.map((r) => (
        <li key={r.id}>
          <button type="button" className="list-row" onClick={() => onOpen(r.id)}>
            <span className="grow">
              <span className="title">{r.name}</span> {isCustomId(r.id) && !bare && <span className="badge">Mine</span>}
              <span className="sub" style={{ display: "block" }}>
                1 {r.servingLabel} · {fmtInt(r.perServing.kcal)} kcal · {fmtG(r.perServing.protein)} protein
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
  return bare ? list : <section className="card">{list}</section>;
}

/** List of foods with kcal and protein per 100 g. */
function FoodList({ foods, onOpen }: { foods: Food[]; onOpen: (id: string) => void }) {
  if (foods.length === 0) return <p className="empty">Nothing found.</p>;
  return (
    <ul className="list">
      {foods.map((f) => (
        <li key={f.id}>
          <button type="button" className="list-row" onClick={() => onOpen(f.id)}>
            <span className="grow">
              <span className="title">{f.name}</span>
              <span className="sub" style={{ display: "block" }}>
                {f.brand ? `${f.brand} · ` : ""}100 g · {fmtInt(f.per100g.kcal)} kcal · {fmtG(f.per100g.protein)} protein
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Nutrients as a label-style table. Missing optional values show as "not known". */
function NutrientTable({ n }: { n: Nutrients }) {
  const opt = (v: number | null, unit = "g") => (v === null ? "not known" : unit === "g" ? fmtG(v) : `${v} ${unit}`);
  return (
    <dl className="kv">
      <dt>Energy</dt>
      <dd>{fmtInt(n.kcal)} kcal</dd>
      <dt>Protein</dt>
      <dd>{fmtG(n.protein)}</dd>
      <dt>Carbohydrate</dt>
      <dd>{fmtG(n.carbs)}</dd>
      <dt>&nbsp;&nbsp;of which sugars</dt>
      <dd>{opt(n.sugar)}</dd>
      <dt>Fat</dt>
      <dd>{fmtG(n.fat)}</dd>
      <dt>&nbsp;&nbsp;of which saturates</dt>
      <dd>{opt(n.satFat)}</dd>
      <dt>Fibre</dt>
      <dd>{fmtG(n.fiber)}</dd>
      <dt>Salt</dt>
      <dd>{opt(n.salt)}</dd>
      {MICRO_KEYS.map((k) => {
        const v = n[k];
        return [
          <dt key={`${k}-t`}>{MICRO_INFO[k].label}</dt>,
          <dd key={`${k}-d`}>{v === null || v === undefined ? "not known" : fmtMicro(v, k)}</dd>,
        ];
      })}
    </dl>
  );
}

/** A dish: per-serving nutrition, the whole pot's ingredients, and actions. */
function RecipeDetail(props: {
  recipe: RecipeWithNutrition;
  onClose: () => void;
  onLog: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { recipe, onClose, onLog, onCopy, onEdit, onDelete } = props;
  const { catalog } = useAppData();
  const custom = isCustomId(recipe.id);
  return (
    <Sheet
      title={recipe.name}
      onClose={onClose}
      headerExtra={<FavouriteButton refId={recipe.id} name={recipe.name} />}
      footer={
        <>
          {custom ? (
            <>
              <button type="button" className="btn btn-danger" onClick={onDelete}>
                Delete
              </button>
              <button type="button" className="btn" onClick={onEdit}>
                Edit
              </button>
            </>
          ) : (
            <button type="button" className="btn" onClick={onCopy}>
              Make my version
            </button>
          )}
          <button type="button" className="btn btn-primary grow" onClick={onLog}>
            Log this
          </button>
        </>
      }
    >
      {recipe.note && <p className="ink-2">{recipe.note}</p>}
      <div className="card stack-sm">
        <h3 className="h3">One {recipe.servingLabel}</h3>
        <MacroLine n={recipe.perServing} />
        <NutrientTable n={recipe.perServing} />
      </div>
      <div className="card stack-sm">
        <h3 className="h3">
          The whole pot: {recipe.servings} {recipe.servings === 1 ? recipe.servingLabel : `${recipe.servingLabel}s`}
        </h3>
        <ul className="list">
          {recipe.ingredients.map((ing, i) => {
            const food = catalog.foodsById.get(ing.foodId);
            return (
              <li key={`${ing.foodId}-${i}`} className="list-row" style={{ cursor: "default" }}>
                <span className="grow">{food?.name ?? "Deleted food"}</span>
                <span className="end small">
                  {fmtG(ing.grams)}
                  {food && <span className="muted"> · {fmtInt(nutrientsForGrams(food.per100g, ing.grams).kcal)} kcal</span>}
                </span>
              </li>
            );
          })}
        </ul>
        {!custom && <p className="small muted">An estimate of a typical home recipe. "Make my version" to match how you cook.</p>}
      </div>
    </Sheet>
  );
}

/** A food: label table per 100 g, portions, where the numbers come from, and actions. */
function FoodDetail(props: { food: Food; onClose: () => void; onLog: () => void; onEdit: () => void; onDelete: () => void }) {
  const { food, onClose, onLog, onEdit, onDelete } = props;
  const custom = isCustomId(food.id);
  const s = food.source;
  return (
    <Sheet
      title={food.name}
      onClose={onClose}
      headerExtra={<FavouriteButton refId={food.id} name={food.name} />}
      footer={
        <>
          {custom && (
            <>
              <button type="button" className="btn btn-danger" onClick={onDelete}>
                Delete
              </button>
              <button type="button" className="btn" onClick={onEdit}>
                Edit
              </button>
            </>
          )}
          <button type="button" className="btn btn-primary grow" onClick={onLog}>
            Log this
          </button>
        </>
      }
    >
      <p className="small muted">
        {food.brand ? `${food.brand} · ` : ""}
        {food.category}
      </p>
      <div className="card stack-sm">
        <h3 className="h3">Per 100 g</h3>
        <NutrientTable n={food.per100g} />
      </div>
      {food.portions.length > 0 && (
        <div className="card stack-sm">
          <h3 className="h3">Portions</h3>
          <ul className="list">
            {food.portions.map(([label, grams]) => (
              <li key={label} className="list-row" style={{ cursor: "default" }}>
                <span className="grow">{label}</span>
                <span className="end small">{fmtInt(nutrientsForGrams(food.per100g, grams).kcal)} kcal</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="card flat stack-sm small">
        <h3 className="h3">Where these numbers come from</h3>
        {s.type === "usda" && (
          <p>
            USDA FoodData Central (SR Legacy, public domain), food {s.fdcId}: "{s.description}".{" "}
            <a href={`https://fdc.nal.usda.gov/food-details/${s.fdcId}/nutrients`} target="_blank" rel="noreferrer">
              Open the source
            </a>
            . Carbs are shown without fibre, like EU labels.
          </p>
        )}
        {s.type === "off" && (
          <p>
            Open Food Facts, barcode {s.barcode} (data under the Open Database License).{" "}
            <a href={`https://world.openfoodfacts.org/product/${s.barcode}`} target="_blank" rel="noreferrer">
              Open the product page
            </a>
            .
          </p>
        )}
        {s.type === "custom" && <p>Typed in by you.</p>}
      </div>
    </Sheet>
  );
}
