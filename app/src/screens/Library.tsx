/**
 * Library.tsx - "Foods": browse the foods by category, filter by diet, see what they are made of and where
 * every number comes from, change any food (Reset brings the original back), and create your own foods and dishes.
 * The way into the nuts and seeds screen is here too.
 */
import { useEffect, useMemo, useState } from "react";
import { deleteCustomFood, deleteCustomRecipe, dishesUsingFood, resetFood, restoreFoodEdit } from "../db";
import { foodSubtitle, nutrientsPer100, plainUnits } from "../lib/amount";
import { isCustomId, type RecipeWithNutrition } from "../lib/catalog";
import { CATEGORY_IDS, categoryLabel } from "../lib/categories";
import { mealForTime, todayKey } from "../lib/dates";
import { matchesDiet } from "../lib/diet";
import { fmtFiber, fmtG, fmtInt } from "../lib/format";
import { fmtMicro, MICRO_INFO, MICRO_KEYS } from "../lib/micros";
import { nutrientsForGrams } from "../lib/nutrition";
import { searchItems } from "../lib/search";
import { text } from "../lib/text";
import type { Food, Nutrients, Recipe } from "../lib/types";
import { useAppData } from "../state/AppData";
import { AddAsMine } from "../components/AddAsMine";
import { DietFilterBar, HiddenByFilter, useDietFilter } from "../components/DietFilterBar";
import { FavouriteButton } from "../components/FavouriteButton";
import { PlusIcon, SearchIcon } from "../components/Icons";
import { MacroLine, Segmented, Sheet } from "../components/ui";
import { FoodMix } from "../pictures/FoodMix";
import { FoodPicture, FoodStack } from "../pictures/FoodStack";
import { NutsHero } from "../pictures/NutsHero";
import { FoodForm } from "./FoodForm";
import { AddFoodSheet } from "./LogSheets";
import { NutsScreen } from "./NutsScreen";
import { RecipeForm } from "./RecipeForm";

type Tab = "foods" | "mine";
/** What the editor sheet shows. `name` = a new food that starts with this name (from a search that found nothing). */
type Editor = { type: "food"; food?: Food; name?: string } | { type: "recipe"; recipe?: Recipe; copyOf?: boolean };

export function Library() {
  const { catalog, showToast } = useAppData();
  const [tab, setTab] = useState<Tab>("foods");
  const [query, setQuery] = useState("");
  const [diet, setDiet] = useDietFilter();
  const [openRecipeId, setOpenRecipeId] = useState<string | null>(null);
  const [openFoodId, setOpenFoodId] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [logId, setLogId] = useState<string | null>(null);
  const [nuts, setNuts] = useState(false);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [nuts]);

  const foundRecipes = useMemo(() => (query.trim() ? searchItems(catalog.recipes, query) : catalog.recipes), [catalog.recipes, query]);
  const foundFoods = useMemo(() => (query.trim() ? searchItems(catalog.foods, query) : catalog.foods), [catalog.foods, query]);
  const recipes = foundRecipes.filter((r) => matchesDiet(r.diet, diet));
  const foods = foundFoods.filter((f) => matchesDiet(f.diet, diet));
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

  /** Brings a built-in food back to its original numbers, with Undo. */
  async function reset(food: Food) {
    const removed = await resetFood(food.id);
    showToast(text.food.wasReset(food.name), removed && { label: "Undo", run: () => void restoreFoodEdit(removed) });
  }

  /** Deletes one of your dishes. */
  async function removeRecipe(recipe: Recipe) {
    if (!window.confirm(`Delete "${recipe.name}"? Days you already logged keep their numbers.`)) return;
    await deleteCustomRecipe(recipe.id);
    setOpenRecipeId(null);
    showToast(`Deleted ${recipe.name}`);
  }

  const browsing = tab === "foods" && !query.trim();
  const shownCategories = CATEGORY_IDS.filter((cat) => foods.some((f) => f.category === cat));

  return (
    <>
      {nuts ? (
        <NutsScreen onBack={() => setNuts(false)} onOpenFood={setOpenFoodId} />
      ) : (
        <div className="screen foods">
          <header className="screen-header">
            <h1 className="h1">Foods</h1>
          </header>
          <Segmented
            label="Show"
            hideLabel
            value={tab}
            onChange={setTab}
            options={[
              { value: "foods", label: "All foods" },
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

          <DietFilterBar filter={diet} onChange={setDiet} />

          {browsing && (
            <button type="button" className="nut-hero plate" onClick={() => setNuts(true)}>
              <span className="nut-hero-words">
                <span className="h2">Nuts and seeds</span>
                <span className="small">Chia, almonds, cashews and more: by the spoon, the handful or 100 g.</span>
                <span className="nut-hero-go">Have a look</span>
              </span>
              <NutsHero />
            </button>
          )}

          {browsing && shownCategories.length > 1 && (
            <div className="chips slide" role="group" aria-label="Jump to a group">
              {shownCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className="chip"
                  aria-label={`Jump to ${categoryLabel(cat)}`}
                  onClick={() => document.getElementById(`cat-${cat}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                >
                  {categoryLabel(cat)}
                </button>
              ))}
            </div>
          )}

          {tab === "foods" &&
            (query.trim() ? (
              <section className="card">
                <FoodList foods={foods} onOpen={setOpenFoodId} />
              </section>
            ) : (
              <div className="foods-grid">
                {shownCategories.map((cat) => (
                  <section key={cat} id={`cat-${cat}`} className="card stack-sm">
                    <h2 className="h2">{categoryLabel(cat)}</h2>
                    <FoodList foods={foods.filter((f) => f.category === cat).sort((a, b) => a.name.localeCompare(b.name))} onOpen={setOpenFoodId} />
                  </section>
                ))}
              </div>
            ))}
          {tab === "foods" && <HiddenByFilter count={foundFoods.length - foods.length} />}
          {tab === "foods" && query.trim() && foundFoods.length === 0 && (
            <AddAsMine name={query.trim()} onAdd={() => setEditor({ type: "food", name: query.trim() })} />
          )}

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
                <h2 className="h2">My dishes</h2>
                {myRecipes.length ? <RecipeList recipes={myRecipes} onOpen={setOpenRecipeId} bare /> : <p className="empty">None yet. Put in what you cook often: the ingredients, and how many servings the pot makes.</p>}
              </section>
              <section className="card stack-sm">
                <h2 className="h2">My foods</h2>
                {myFoods.length ? <FoodList foods={myFoods} onOpen={setOpenFoodId} /> : <p className="empty">None yet. Add packs you buy often, from the label.</p>}
              </section>
            </>
          )}
        </div>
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
          onReset={() => void reset(openFood)}
        />
      )}
      {editor?.type === "food" && (
        <Sheet title={editor.food ? "Edit food" : "New food"} onClose={() => setEditor(null)} tall>
          <FoodForm
            initial={editor.food}
            initialName={editor.name}
            onSaved={(f) => {
              const fromSearch = editor.name !== undefined;
              setEditor(null);
              if (fromSearch) {
                // the search that found nothing: show the new food where it now lives
                setQuery("");
                setTab("mine");
              }
              showToast(fromSearch ? `Saved ${f.name}. It is under Mine.` : `Saved ${f.name}`);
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
    </>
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
            <FoodStack n={r.perServing} />
            <span className="grow">
              <span className="title">{r.name}</span> {isCustomId(r.id) && !bare && <span className="badge">Mine</span>}
              <span className="sub line">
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

/** List of foods with kcal and protein per 100 g (100 ml for liquids). */
function FoodList({ foods, onOpen }: { foods: Food[]; onOpen: (id: string) => void }) {
  if (foods.length === 0) return <p className="empty">Nothing found.</p>;
  return (
    <ul className="list">
      {foods.map((f) => (
        <li key={f.id}>
          <button type="button" className="list-row" onClick={() => onOpen(f.id)}>
            <FoodPicture foodId={f.id} n={f.per100g} />
            <span className="grow">
              <span className="title">{f.name}</span> {f.edited && <span className="badge">{text.food.edited}</span>}
              <span className="sub line">{foodSubtitle(f)}</span>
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
      <dd>{fmtFiber(n)}</dd>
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
      <FoodMix n={recipe.perServing} />
      {recipe.note && <p className="ink-2">{recipe.note}</p>}
      <p className="small muted">{text.diets[recipe.diet]}</p>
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
                  {food?.base === "ml" ? `${fmtInt(ing.grams)} ml` : fmtG(ing.grams)}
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

/** A food: label table per 100 g (or 100 ml), portions, where the numbers come from, and actions. */
function FoodDetail(props: {
  food: Food;
  onClose: () => void;
  onLog: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onReset: () => void;
}) {
  const { food, onClose, onLog, onEdit, onDelete, onReset } = props;
  const units = plainUnits(food);
  const [unit, setUnit] = useState(units[0]);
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
            <button type="button" className="btn btn-danger" onClick={onDelete}>
              {text.food.delete}
            </button>
          )}
          {food.edited && (
            <button type="button" className="btn" onClick={onReset}>
              {text.food.reset}
            </button>
          )}
          <button type="button" className="btn" onClick={onEdit}>
            {text.food.edit}
          </button>
          <button type="button" className="btn btn-primary grow" onClick={onLog}>
            {text.food.logThis}
          </button>
        </>
      }
    >
      <p className="small muted">
        {food.brand ? `${food.brand} · ` : ""}
        {categoryLabel(food.category)} · {text.diets[food.diet ?? "unknown"]} {food.edited && <span className="badge">{text.food.edited}</span>}
      </p>
      {food.rennet && <p className="small muted">{text.rennetNote}</p>}
      <FoodMix n={food.per100g} foodId={food.id} />
      <div className="card stack-sm">
        {units.length > 1 ? (
          <Segmented
            label={text.per100(unit)}
            hideLabel
            value={unit}
            onChange={setUnit}
            options={units.map((u) => ({ value: u, label: text.per100(u) }))}
          />
        ) : (
          <h3 className="h3">{text.per100(unit)}</h3>
        )}
        <NutrientTable n={nutrientsPer100(food, unit)} />
      </div>
      {food.portions.length > 0 && (
        <div className="card stack-sm">
          <h3 className="h3">Portions</h3>
          <ul className="list">
            {food.portions.map(([label, grams], i) => (
              <li key={`${label}-${i}`} className="list-row" style={{ cursor: "default" }}>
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
        {s.type === "custom" && <p>{text.food.typedByYou}</p>}
        {food.edited && <p>{text.food.changedByYou}</p>}
      </div>
    </Sheet>
  );
}
