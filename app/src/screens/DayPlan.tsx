/**
 * DayPlan.tsx - "Plan my day": a whole day of food (or the rest of it) that fits your targets.
 * First the wishes, all optional: meals a day, the diet filter, the foods you like, and what is never suggested.
 * Then the plan: every meal with normal portions, how close each target is, and an honest note when your foods
 * can not get there (with foods that would help). "Add to my day" puts it in as planned food, ticked when eaten.
 */
import { useMemo, useState } from "react";
import { addEntry, deleteEntries, updateProfile } from "../db";
import { amountLabel, entryFields } from "../lib/amount";
import { CATEGORY_IDS, categoryLabel } from "../lib/categories";
import { closeEnough, MEAL_COUNTS, planDay, planFoods, type MacroKey, type PlanWishes } from "../lib/dayplan";
import { fmtG, fmtInt } from "../lib/format";
import { searchItems } from "../lib/search";
import type { MacroSet } from "../lib/targets";
import type { Meal } from "../lib/types";
import { useAppData } from "../state/AppData";
import { DietFilterBar, useDietFilter } from "../components/DietFilterBar";
import { AlertIcon, CheckIcon, CloseIcon, SearchIcon, TurnIcon } from "../components/Icons";
import { Chips, Sheet } from "../components/ui";
import { FoodPicture } from "../pictures/FoodStack";

const GROUPS = CATEGORY_IDS.filter((c) => !["drinks", "hotdrinks", "oils", "snacks", "other"].includes(c));
const NAMES: Record<MacroKey, string> = { kcal: "Calories", protein: "Protein", fiber: "Fibre", fat: "Fat", carbs: "Carbs" };
const ORDER: MacroKey[] = ["kcal", "protein", "fiber", "fat", "carbs"];

/** "2,400 kcal" or "92 g". */
function amountOf(key: MacroKey, value: number): string {
  return key === "kcal" ? `${fmtInt(value)} kcal` : fmtG(value);
}

interface Props {
  day: string;
  goal: MacroSet; // what to plan for: the day's targets, minus what is already eaten or planned
  filled: Meal[]; // meals that already have food: the plan leaves them out
  whole: boolean; // nothing on the day yet
  onClose: () => void;
}

export function DayPlanSheet({ day, goal, filled, whole, onClose }: Props) {
  const { catalog, profile, showToast } = useAppData();
  const [diet, setDiet] = useDietFilter();
  const [step, setStep] = useState<"wishes" | "plan">(profile?.mealsPerDay === undefined ? "wishes" : "plan");
  const [meals, setMeals] = useState(profile?.mealsPerDay ?? 3);
  const [likes, setLikes] = useState<string[]>(profile?.likes ?? []);
  const [seed, setSeed] = useState(1);
  const [query, setQuery] = useState("");
  const dislikes = profile?.dislikes ?? [];
  const wishes: PlanWishes = { meals, diet, dislikes, likes };
  const plan = useMemo(
    () => (step === "plan" ? planDay(catalog.foods, goal, { meals, diet, dislikes, likes }, seed, filled) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the arrays are compared by their content
    [step, catalog, goal, meals, diet, dislikes.join(), likes.join(), seed, filled.join()],
  );

  /** Saves the wishes on this phone and shows the plan. */
  function makePlan() {
    void updateProfile({ mealsPerDay: meals, likes });
    setSeed(1);
    setStep("plan");
  }

  /** Puts the plan into the day as planned food, with one Undo. */
  async function addToDay() {
    if (!plan) return;
    const ids: string[] = [];
    for (const meal of plan.meals) {
      for (const item of meal.items) ids.push(await addEntry({ ...entryFields({ kind: "food", food: item.food }, item.amount, day, meal.meal), planned: true }));
    }
    onClose();
    showToast(`Planned ${ids.length} items. Tick them when you eat them.`, { label: "Undo", run: () => void deleteEntries(ids) });
  }

  /** A food that would help goes into your foods, and the plan is made again. */
  function takeHelper(id: string) {
    const next = [...likes, id];
    setLikes(next);
    void updateProfile({ likes: next });
  }

  // ---------- the wishes ----------
  if (step === "wishes") {
    const choosable = planFoods(catalog.foods, { ...wishes, likes: [] });
    const found = query.trim() ? searchItems(choosable, query).slice(0, 30) : choosable.filter((f) => likes.includes(f.id));
    const save = (list: string[]) => void updateProfile({ dislikes: list });
    const hiddenFoods = dislikes.filter((id) => catalog.foodsById.has(id));
    return (
      <Sheet
        title="Plan my day"
        onClose={onClose}
        tall
        footer={
          <div className="grid-2 grow">
            <button type="button" className="btn" onClick={() => { setLikes([]); setStep("plan"); }}>
              Skip
            </button>
            <button type="button" className="btn btn-primary" onClick={makePlan}>
              Make my plan
            </button>
          </div>
        }
      >
        <p className="small ink-2">All optional. Skip it, and the plan uses every food in the list.</p>
        <Chips label="Meals a day" value={String(meals)} options={MEAL_COUNTS.map((n) => ({ value: String(n), label: String(n) }))} onChange={(v) => setMeals(Number(v))} />
        <DietFilterBar filter={diet} onChange={setDiet} />
        <div className="field">
          <span className="field-label">Foods I like {likes.length > 0 && `(${likes.length})`}</span>
          <p className="small muted">Only these go into the plan. None picked = any food.</p>
          {likes.length > 0 && (
            <div className="chips">
              {likes.map((id) => {
                const food = catalog.foodsById.get(id);
                return food ? (
                  <button key={id} type="button" className="chip" aria-label={`Remove ${food.name}`} onClick={() => setLikes(likes.filter((x) => x !== id))}>
                    {food.name} <CloseIcon size={14} />
                  </button>
                ) : null;
              })}
            </div>
          )}
          <label className="input-wrap">
            <span className="sr-only">Find a food you like</span>
            <input className="input" type="search" placeholder="Find a food: lentils, oats, paneer..." value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
            <span className="unit">
              <SearchIcon size={20} />
            </span>
          </label>
          {query.trim() && (
            <ul className="list like-list">
              {found.map((f) => {
                const on = likes.includes(f.id);
                return (
                  <li key={f.id}>
                    <button type="button" className="list-row" aria-pressed={on} onClick={() => setLikes(on ? likes.filter((x) => x !== f.id) : [...likes, f.id])}>
                      <FoodPicture foodId={f.id} n={f.per100g} />
                      <span className="grow title">{f.name}</span>
                      {on && <CheckIcon />}
                    </button>
                  </li>
                );
              })}
              {found.length === 0 && <li className="empty">Nothing found with this filter.</li>}
            </ul>
          )}
        </div>
        <div className="field">
          <span className="field-label">Never suggest</span>
          <div className="chips">
            {GROUPS.map((c) => {
              const off = dislikes.includes(c);
              return (
                <button key={c} type="button" className="chip" aria-pressed={off} onClick={() => save(off ? dislikes.filter((d) => d !== c) : [...dislikes, c])}>
                  {categoryLabel(c)}
                </button>
              );
            })}
          </div>
          {hiddenFoods.length > 0 && (
            <button type="button" className="link-btn" onClick={() => save(dislikes.filter((d) => !hiddenFoods.includes(d)))}>
              Show the {hiddenFoods.length} hidden food{hiddenFoods.length === 1 ? "" : "s"} again
            </button>
          )}
        </div>
      </Sheet>
    );
  }

  // ---------- the plan ----------
  return (
    <Sheet
      title={whole ? "Your day" : "The rest of the day"}
      onClose={onClose}
      tall
      footer={
        plan ? (
          <button type="button" className="btn btn-primary btn-block" onClick={() => void addToDay()}>
            Add to my day
          </button>
        ) : undefined
      }
    >
      <p className="small ink-2">
        {whole ? "A whole day for your targets" : "For what is still open"}: {fmtInt(goal.kcal)} kcal, {fmtG(goal.protein)} protein, {fmtG(goal.fiber)} fibre.
      </p>
      {!plan ? (
        <p className="empty">{goal.kcal < 150 ? "This day is nearly full already. Nothing left to plan." : "No food fits your choices. Change the filter or pick more foods."}</p>
      ) : (
        <>
          <div className="day-plan">
            {plan.meals.map((m) => (
              <section key={m.label} className="plate day-plan-meal" aria-label={m.label}>
                <div className="spread">
                  <h3 className="h3">{m.label}</h3>
                  <span className="small muted">{fmtInt(m.items.reduce((s, i) => s + i.nutrients.kcal, 0))} kcal</span>
                </div>
                <ul className="list">
                  {m.items.map((i) => (
                    <li key={i.food.id} className="list-row">
                      <FoodPicture foodId={i.food.id} n={i.food.per100g} />
                      <span className="grow">
                        <span className="title">{i.food.name}</span>
                        <span className="sub line">{amountLabel({ kind: "food", food: i.food }, i.amount)}</span>
                      </span>
                      <span className="end small">
                        {fmtInt(i.nutrients.kcal)} kcal
                        <span className="sub line">{fmtG(i.nutrients.protein)} protein</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <ul className="plan-check" aria-label="How close the plan is">
            {ORDER.map((key) => {
              const ok = closeEnough(key, plan.totals[key], goal[key]);
              return (
                <li key={key} className={ok ? "ok" : "off"}>
                  {ok ? <CheckIcon size={18} /> : <AlertIcon size={18} />}
                  <span className="grow">{NAMES[key]}</span>
                  <b>{amountOf(key, plan.totals[key])}</b>
                  <span className="small muted">of {amountOf(key, goal[key])}</span>
                </li>
              );
            })}
          </ul>
          {plan.misses.length > 0 && (
            <div className="plan-honest stack-sm" role="status">
              <p>
                {plan.misses.map((m) => `${NAMES[m.key]} reaches ${amountOf(m.key, m.got)} of ${amountOf(m.key, m.want)}`).join(". ")}.{" "}
                {likes.length ? "Your foods can not get closer." : "This is as close as these foods get."}
              </p>
              {likes.length > 0 && plan.helpers.length > 0 && (
                <>
                  <p className="small">These would help. Add one to your foods:</p>
                  <div className="chips">
                    {plan.helpers.map((f) => (
                      <button key={f.id} type="button" className="chip" onClick={() => takeHelper(f.id)}>
                        + {f.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          <div className="grid-2">
            <button type="button" className="btn btn-sm" onClick={() => setSeed((s) => s + 1)}>
              <TurnIcon size={18} /> New suggestion
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setStep("wishes")}>
              Change my choices
            </button>
          </div>
        </>
      )}
      <p className="small muted">Worked out on this phone from your food list, in normal portions, so it is about right. Not a medical diet plan.</p>
    </Sheet>
  );
}
