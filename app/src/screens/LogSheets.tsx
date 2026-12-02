/**
 * LogSheets.tsx - the pop-ups for logging food:
 *  - AddFoodSheet: search a dish or food, pick how much and which meal, add it
 *  - EntrySheet: change or delete something already logged
 *  - AmountPicker: the "how much" part both of them share
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { addEntry, deleteEntry, favouriteIds, recentRefIds, updateEntry } from "../db";
import {
  amountNutrients,
  amountReading,
  amountToEdit,
  convertAmount,
  defaultAmount,
  entryFields,
  GRAMS,
  ML,
  pickableId,
  pickableName,
  pickableSubtitle,
  plainUnits,
  portionStep,
  servingStep,
  type Amount,
  type Pickable,
} from "../lib/amount";
import { isCustomId, type Catalog } from "../lib/catalog";
import { matchesDiet } from "../lib/diet";
import { fmtQty } from "../lib/format";
import { searchItems } from "../lib/search";
import { text } from "../lib/text";
import type { Food, LogEntry, Meal } from "../lib/types";
import { useAppData } from "../state/AppData";
import { DietFilterBar, HiddenByFilter, useDietFilter } from "../components/DietFilterBar";
import { FavouriteButton } from "../components/FavouriteButton";
import { ChevronLeft, SearchIcon, TrashIcon } from "../components/Icons";
import { Chips, MacroLine, NumberField, Sheet, Stepper } from "../components/ui";
import { FoodForm } from "./FoodForm";

export const MEALS: { value: Meal; label: string }[] = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "snack", label: "Snacks" },
  { value: "dinner", label: "Dinner" },
];

/** Label for a meal value: "snack" -> "Snacks". */
export function mealLabel(meal: Meal): string {
  return MEALS.find((m) => m.value === meal)?.label ?? meal;
}

/** Finds a food or dish in the catalog by id. */
export function findPickable(catalog: Catalog, id: string): Pickable | null {
  const recipe = catalog.recipesById.get(id);
  if (recipe) return { kind: "recipe", recipe };
  const food = catalog.foodsById.get(id);
  return food ? { kind: "food", food } : null;
}

// ---------- AmountPicker ----------

/** The "how much" controls: units + number for foods, a servings stepper for dishes. Shows live nutrition. */
export function AmountPicker({ item, amount, onChange }: { item: Pickable; amount: Amount; onChange: (a: Amount) => void }) {
  if (item.kind === "recipe") {
    const r = item.recipe;
    return (
      <div className="stack">
        <Stepper
          label={`How many (1 ${r.servingLabel} each)`}
          value={amount.quantity}
          step={servingStep(r.servingLabel)}
          min={0.25}
          suffix={amount.quantity === 1 ? r.servingLabel : `${r.servingLabel}s`}
          onChange={(q) => onChange({ ...amount, quantity: q })}
        />
        <MacroLine n={amountNutrients(item, amount)} />
      </div>
    );
  }

  const food = item.food;
  const unitOptions = [
    ...food.portions.map(([label]) => ({ value: label, label })),
    ...plainUnits(food).map((u) => ({ value: u as string, label: u === ML ? text.millilitres : text.grams })),
  ];
  return (
    <div className="stack">
      {unitOptions.length > 1 && (
        <Chips
          label="Measure in"
          value={amount.unit}
          options={unitOptions}
          onChange={(unit) => onChange(convertAmount(food, amount, unit))}
        />
      )}
      {amount.unit === GRAMS || amount.unit === ML ? (
        <NumberField
          label="Amount"
          unit={amount.unit}
          value={amount.quantity}
          onChange={(v) => onChange({ ...amount, quantity: v ?? 0 })}
          error={amount.quantity <= 0 ? "Type how much" : undefined}
        />
      ) : (
        <Stepper
          label="How many"
          value={amount.quantity}
          step={portionStep(amount.unit)}
          min={0.25}
          suffix={`= ${amountReading(food, amount)}`}
          onChange={(q) => onChange({ ...amount, quantity: q })}
        />
      )}
      <MacroLine n={amountNutrients(item, amount)} />
    </div>
  );
}

// ---------- AddFoodSheet ----------

type Filter = "all" | "dishes" | "foods" | "mine";

interface AddFoodSheetProps {
  day: string;
  initialMeal: Meal;
  onClose: () => void;
  preselectId?: string; // open straight on the amount step for this food/dish
}

/** Search, pick an amount and a meal, add. Also lets you create a food that is not in the list. */
export function AddFoodSheet({ day, initialMeal, onClose, preselectId }: AddFoodSheetProps) {
  const { catalog, showToast } = useAppData();
  const preselected = preselectId ? findPickable(catalog, preselectId) : null;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [diet, setDiet] = useDietFilter();
  const [picked, setPicked] = useState<Pickable | null>(preselected);
  const [amount, setAmount] = useState<Amount | null>(preselected ? defaultAmount(preselected) : null);
  const [meal, setMeal] = useState<Meal>(initialMeal);
  const [creating, setCreating] = useState(false);
  const recentIds = useLiveQuery(() => recentRefIds(), [], [] as string[]);
  const starredIds = useLiveQuery(() => favouriteIds(), [], [] as string[]);

  const allItems: Pickable[] = useMemo(
    () => [
      ...catalog.recipes.map((recipe) => ({ kind: "recipe" as const, recipe })),
      ...catalog.foods.map((food) => ({ kind: "food" as const, food })),
    ],
    [catalog],
  );

  const found = useMemo(() => {
    const inFilter = allItems.filter((p) => {
      if (filter === "dishes") return p.kind === "recipe";
      if (filter === "foods") return p.kind === "food";
      if (filter === "mine") return isCustomId(p.kind === "food" ? p.food.id : p.recipe.id);
      return true;
    });
    if (!query.trim()) return inFilter;
    // search works on name/aliases/brand, so give it those fields and map back to the item
    const searchable = inFilter.map((p) => ({
      id: p.kind === "food" ? p.food.id : p.recipe.id,
      name: pickableName(p),
      aliases: p.kind === "food" ? p.food.aliases : p.recipe.aliases,
      brand: p.kind === "food" ? p.food.brand : undefined,
      item: p,
    }));
    return searchItems(searchable, query).map((s) => s.item);
  }, [allItems, filter, query]);

  const passesDiet = (p: Pickable) => matchesDiet(p.kind === "food" ? p.food.diet : p.recipe.diet, diet);
  const shown = found.filter(passesDiet);

  const inCatalog = (ids: string[]) => ids.map((id) => findPickable(catalog, id)).filter((p): p is Pickable => p !== null && passesDiet(p));
  const favourites = inCatalog(starredIds);
  const recent = inCatalog(recentIds.filter((id) => !starredIds.includes(id))); // a starred one is already in the list above

  /** Opens the amount step for an item. */
  function pick(item: Pickable) {
    setPicked(item);
    setAmount(defaultAmount(item));
  }

  /** Saves the entry, closes, and offers Undo. */
  async function add() {
    if (!picked || !amount || amount.quantity <= 0) return;
    const fields = entryFields(picked, amount, day, meal);
    const id = await addEntry(fields);
    onClose();
    showToast(`Added ${fields.name} to ${mealLabel(meal).toLowerCase()}`, { label: "Undo", run: () => void deleteEntry(id) });
  }

  // Step 3 (optional): create a new food, then go straight to its amount step
  if (creating) {
    return (
      <Sheet title="New food" onClose={onClose} tall>
        <button type="button" className="link-btn" onClick={() => setCreating(false)}>
          Back to search
        </button>
        <FoodForm
          initialName={query}
          onSaved={(food: Food) => {
            setCreating(false);
            pick({ kind: "food", food });
          }}
        />
      </Sheet>
    );
  }

  // Step 2: how much, which meal
  if (picked && amount) {
    return (
      <Sheet
        title={pickableName(picked)}
        onClose={onClose}
        headerExtra={<FavouriteButton refId={pickableId(picked)} name={pickableName(picked)} />}
        footer={
          <button type="button" className="btn btn-primary btn-block" onClick={add} disabled={amount.quantity <= 0}>
            Add to {mealLabel(meal).toLowerCase()}
          </button>
        }
      >
        {!preselected && (
          <button type="button" className="link-btn row" onClick={() => setPicked(null)}>
            <ChevronLeft size={18} /> Back to search
          </button>
        )}
        <p className="small muted">{pickableSubtitle(picked)}</p>
        {picked.kind === "recipe" && picked.recipe.note && <p className="small ink-2">{picked.recipe.note}</p>}
        <AmountPicker item={picked} amount={amount} onChange={setAmount} />
        <Chips label="Meal" value={meal} options={MEALS} onChange={setMeal} />
      </Sheet>
    );
  }

  // Step 1: search
  const browsing = !query.trim() && filter === "all";
  return (
    <Sheet title={`Add to ${mealLabel(meal).toLowerCase()}`} onClose={onClose} tall>
      <label className="input-wrap">
        <span className="sr-only">Search dishes and foods</span>
        <input
          className="input"
          type="search"
          placeholder="Search: dal, roti, quark, apple..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          data-autofocus="true"
          autoComplete="off"
          enterKeyHint="search"
        />
        <span className="unit">
          <SearchIcon size={20} />
        </span>
      </label>
      <Chips
        label="Show"
        value={filter}
        options={[
          { value: "all", label: "All" },
          { value: "dishes", label: "Home dishes" },
          { value: "foods", label: "Foods" },
          { value: "mine", label: "Mine" },
        ]}
        onChange={setFilter}
      />
      <DietFilterBar filter={diet} onChange={setDiet} />
      {browsing && favourites.length > 0 && <ItemList title="Favourites" items={favourites} onPick={pick} />}
      {browsing && recent.length > 0 && <ItemList title="Recent" items={recent} onPick={pick} />}
      <ItemList
        title={query.trim() ? `${shown.length} found` : filter === "all" ? "Everything" : undefined}
        items={shown.slice(0, query.trim() ? 50 : 200)}
        onPick={pick}
        emptyText={filter === "mine" ? "You have not created any foods or dishes yet." : "Nothing found."}
      />
      <HiddenByFilter count={found.length - shown.length} />
      <div className="card flat stack-sm">
        <p className="small">Not in the list? Type it in from the pack label.</p>
        <button type="button" className="btn btn-sm" onClick={() => setCreating(true)}>
          Create a food
        </button>
      </div>
    </Sheet>
  );
}

/** A titled list of foods/dishes; tapping one picks it. */
function ItemList({ title, items, onPick, emptyText }: { title?: string; items: Pickable[]; onPick: (p: Pickable) => void; emptyText?: string }) {
  return (
    <section className="stack-sm">
      {title && <h3 className="eyebrow">{title}</h3>}
      {items.length === 0 && emptyText ? (
        <p className="empty">{emptyText}</p>
      ) : (
        <ul className="list">
          {items.map((p) => {
            const id = p.kind === "food" ? p.food.id : p.recipe.id;
            return (
              <li key={id}>
                <button type="button" className="list-row" onClick={() => onPick(p)}>
                  <span className="grow">
                    <span className="title">{pickableName(p)}</span>{" "}
                    {p.kind === "recipe" && <span className="badge">Dish</span>}
                    {isCustomId(id) && <span className="badge">Mine</span>}
                    <span className="sub" style={{ display: "block" }}>
                      {pickableSubtitle(p)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ---------- EntrySheet ----------

/** Change the amount or meal of a logged entry, or delete it. */
export function EntrySheet({ entry, onClose }: { entry: LogEntry; onClose: () => void }) {
  const { catalog, showToast } = useAppData();
  const item = findPickable(catalog, entry.refId);
  const [before] = useState<Amount>(() => amountToEdit(item, entry));
  const [amount, setAmount] = useState<Amount>(before);
  const sameAmount = amount.unit === before.unit && amount.quantity === before.quantity;
  const [meal, setMeal] = useState<Meal>(entry.meal);

  /**
   * Saves the meal, and for a new amount a fresh nutrient snapshot. With the same amount the old snapshot stays:
   * moving an old entry to another meal must not bring in numbers you changed later.
   */
  async function save() {
    if (item && !sameAmount) {
      const f = entryFields(item, amount, entry.date, meal);
      await updateEntry(entry.id, {
        meal,
        amountLabel: f.amountLabel,
        unit: f.unit,
        quantity: f.quantity,
        nutrients: f.nutrients,
        grams: f.kind === "food" ? f.grams : undefined,
        ml: f.kind === "food" ? f.ml : undefined,
        servings: f.kind === "recipe" ? f.servings : undefined,
      });
    } else {
      await updateEntry(entry.id, { meal });
    }
    onClose();
  }

  /** Deletes the entry and offers Undo (puts the same entry back). */
  async function remove() {
    await deleteEntry(entry.id);
    onClose();
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = entry;
    showToast(`Removed ${entry.name}`, { label: "Undo", run: () => void addEntry(rest) });
  }

  return (
    <Sheet
      title={entry.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-danger" onClick={remove} aria-label={`Delete ${entry.name}`}>
            <TrashIcon size={20} /> Delete
          </button>
          <button type="button" className="btn btn-primary grow" onClick={save} disabled={amount.quantity <= 0}>
            Save
          </button>
        </>
      }
    >
      <p className="small muted">
        Logged as {entry.amountLabel}
        {entry.kind === "recipe" && entry.servings !== undefined ? ` (${fmtQty(entry.servings)} servings)` : ""}
      </p>
      {item ? (
        <AmountPicker item={item} amount={amount} onChange={setAmount} />
      ) : (
        <>
          <p className="note">This food was deleted from your list, so only the meal can be changed. The numbers stay as logged.</p>
          <MacroLine n={entry.nutrients} />
        </>
      )}
      <Chips label="Meal" value={meal} options={MEALS} onChange={setMeal} />
    </Sheet>
  );
}
