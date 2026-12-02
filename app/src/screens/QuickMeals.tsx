/**
 * QuickMeals.tsx - two fast ways to log:
 *  - QuickAddForm: only calories ("restaurant, about 700 kcal"), marked as a guess
 *  - SaveMealSheet and MyMeals: save a combination once, log it with one tap
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { addEntry, db, deleteEntry, deleteSavedMeal, newId, saveMeal } from "../db";
import { amountNutrients, entryFields, hasUnit } from "../lib/amount";
import type { Catalog } from "../lib/catalog";
import { fmtInt } from "../lib/format";
import { sumNutrients } from "../lib/nutrition";
import { isQuick, QUICK_ID, QUICK_MAX_KCAL, quickNutrients } from "../lib/quick";
import type { LogEntry, Meal, SavedMeal } from "../lib/types";
import { useAppData } from "../state/AppData";
import { PlusIcon, TrashIcon } from "../components/Icons";
import { NumberField, Sheet } from "../components/ui";
import { FoodStack } from "../pictures/FoodStack";
import { findPickable } from "./LogSheets";

// ---------- quick add ----------

/** The fields of a quick entry; used for a new one and for changing one. */
export function QuickFields({ name, kcal, protein, onName, onKcal, onProtein }: {
  name: string;
  kcal: number | null;
  protein: number | null;
  onName: (v: string) => void;
  onKcal: (v: number | null) => void;
  onProtein: (v: number | null) => void;
}) {
  return (
    <div className="stack">
      <label className="field">
        <span>What was it? (optional)</span>
        <input className="input" value={name} placeholder="Restaurant, birthday cake..." onChange={(e) => onName(e.target.value)} />
      </label>
      <div className="grid-2">
        <NumberField label="Calories, about" unit="kcal" integer value={kcal} onChange={onKcal} placeholder="700" error={kcal !== null && !quickOk(kcal) ? `Between 1 and ${QUICK_MAX_KCAL}` : undefined} />
        <NumberField label="Protein (optional)" unit="g" value={protein} onChange={onProtein} placeholder="?" />
      </div>
      <p className="small muted">
        It counts as a guess. Fat, carbs, fibre and the rest stay "not known", so the day's numbers for them are too low.
      </p>
    </div>
  );
}

/** Are these calories believable? */
export function quickOk(kcal: number | null): kcal is number {
  return kcal !== null && kcal > 0 && kcal <= QUICK_MAX_KCAL;
}

/** Protein can not have more calories than the whole meal. */
export function quickProtein(kcal: number, protein: number | null): number | null {
  return protein !== null && protein >= 0 && protein * 4 <= kcal * 1.1 ? protein : null;
}

export function QuickAddForm({ day, meal, onDone }: { day: string; meal: Meal; onDone: () => void }) {
  const { showToast } = useAppData();
  const [name, setName] = useState("");
  const [kcal, setKcal] = useState<number | null>(null);
  const [protein, setProtein] = useState<number | null>(null);

  async function add() {
    if (!quickOk(kcal)) return;
    const label = name.trim() || "Quick entry";
    const id = await addEntry({
      date: day, meal, kind: "food", refId: QUICK_ID, name: label, amountLabel: "a guess",
      nutrients: quickNutrients(kcal, quickProtein(kcal, protein)),
    });
    onDone();
    showToast(`Added ${label}`, { label: "Undo", run: () => void deleteEntry(id) });
  }

  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void add(); }}>
      <QuickFields name={name} kcal={kcal} protein={protein} onName={setName} onKcal={setKcal} onProtein={setProtein} />
      <button type="submit" className="btn btn-primary btn-block" disabled={!quickOk(kcal)}>
        Add{kcal ? ` ${fmtInt(kcal)} kcal` : ""}
      </button>
    </form>
  );
}

// ---------- my meals ----------

/** The parts of a saved meal that can still be logged. */
function loggable(meal: SavedMeal, catalog: Catalog) {
  return meal.items.flatMap((item) => {
    const p = findPickable(catalog, item.refId);
    if (!p) return [];
    // a size that was renamed or removed: the saved grams still say how much it was
    if (p.kind === "food" && !hasUnit(p.food, item.unit)) {
      return item.base === undefined ? [] : [{ item: p, amount: { unit: p.food.base ?? "g", quantity: item.base } }];
    }
    return [{ item: p, amount: { unit: item.unit, quantity: item.quantity } }];
  });
}

/** The list in "add food": one tap logs the whole meal. */
export function MyMeals({ day, meal, onDone }: { day: string; meal: Meal; onDone: () => void }) {
  const { catalog, showToast } = useAppData();
  const meals = useLiveQuery(() => db.savedMeals.orderBy("updatedAt").reverse().toArray(), [], [] as SavedMeal[]);
  if (meals.length === 0) return null;

  /** Logs every part of the meal, with one Undo. */
  async function log(m: SavedMeal) {
    const parts = loggable(m, catalog);
    const ids: string[] = [];
    for (const p of parts) ids.push(await addEntry(entryFields(p.item, p.amount, day, meal)));
    onDone();
    const missing = m.items.length - parts.length;
    showToast(`Added ${m.name}${missing ? ` (${missing} food${missing === 1 ? " is" : "s are"} gone from your list)` : ""}`, {
      label: "Undo",
      run: () => void Promise.all(ids.map(deleteEntry)),
    });
  }

  return (
    <section className="stack-sm">
      <h3 className="eyebrow">My meals</h3>
      <ul className="list">
        {meals.map((m) => {
          const sum = sumNutrients(loggable(m, catalog).map((p) => amountNutrients(p.item, p.amount)));
          return (
            <li key={m.id} className="idea-row">
              <button type="button" className="list-row" onClick={() => void log(m)} aria-label={`Add my meal ${m.name}`}>
                <FoodStack n={sum} />
                <span className="grow">
                  <span className="title">{m.name}</span>
                  <span className="sub line">
                    {m.items.length} food{m.items.length === 1 ? "" : "s"} · {fmtInt(sum.kcal)} kcal
                  </span>
                </span>
                <PlusIcon />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Delete my meal ${m.name}`}
                onClick={async () => {
                  await deleteSavedMeal(m.id);
                  showToast(`Deleted ${m.name}`, { label: "Undo", run: () => void saveMeal(m) });
                }}
              >
                <TrashIcon size={18} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** "Save as my meal": a name, and done. Quick entries are guesses, so they are left out. */
export function SaveMealSheet({ entries, suggestedName, onClose }: { entries: LogEntry[]; suggestedName: string; onClose: () => void }) {
  const { showToast } = useAppData();
  const [name, setName] = useState(suggestedName);
  const items = entries
    .filter((e) => !isQuick(e))
    .map((e) => ({ refId: e.refId, unit: e.unit ?? "g", quantity: e.quantity ?? e.grams ?? 100, ...((e.grams ?? e.ml) !== undefined && { base: e.grams ?? e.ml }) }));

  async function save() {
    if (!name.trim() || items.length === 0) return;
    await saveMeal({ id: `meal-${newId()}`, name: name.trim(), items });
    onClose();
    showToast(`Saved ${name.trim()}. You find it under "Add food".`);
  }

  return (
    <Sheet
      title="Save as my meal"
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary btn-block" onClick={() => void save()} disabled={!name.trim() || items.length === 0}>
          Save
        </button>
      }
    >
      <label className="field">
        <span>Name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <p className="small ink-2">
        {items.length} food{items.length === 1 ? "" : "s"}: {entries.filter((e) => !isQuick(e)).map((e) => e.name).join(", ")}
      </p>
    </Sheet>
  );
}
