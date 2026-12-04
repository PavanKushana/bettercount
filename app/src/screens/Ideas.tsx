/**
 * Ideas.tsx - "What can I eat?" on Today: foods that fit what is still missing, in normal portions.
 * One tap adds a food (with Undo). "Not for me" hides it, and whole groups can be switched off.
 */
import { useState } from "react";
import { addEntry, deleteEntry, updateProfile } from "../db";
import { amountLabel, entryFields } from "../lib/amount";
import { CATEGORY_IDS, categoryLabel } from "../lib/categories";
import { fmtG, fmtInt } from "../lib/format";
import { foodIdeas, ideaPairs, type Idea, type Left } from "../lib/ideas";
import type { Meal } from "../lib/types";
import { useAppData } from "../state/AppData";
import { DietFilterBar, useDietFilter } from "../components/DietFilterBar";
import { CloseIcon, PlusIcon, TurnIcon } from "../components/Icons";
import { Sheet } from "../components/ui";
import { FoodPicture } from "../pictures/FoodStack";

const GROUPS = CATEGORY_IDS.filter((c) => !["drinks", "hotdrinks", "oils", "snacks", "ready"].includes(c));

/** The short sentence about what is open: "44 g protein and 11 g fibre to go, 670 kcal left". */
function openText(left: Left): string {
  const parts = [left.protein > 0.5 && `${fmtG(left.protein)} protein`, left.fiber > 0.5 && `${fmtG(left.fiber)} fibre`].filter(Boolean);
  return `${parts.join(" and ")} to go, ${fmtInt(left.kcal)} kcal left.`;
}

/** What an idea gives: "30 g protein, 0 g fibre · 165 kcal". */
function gives(i: Idea): string {
  const fibre = i.nutrients.fiber !== null && i.nutrients.fiber >= 1 ? ` + ${fmtG(i.nutrients.fiber)} fibre` : "";
  return `${fmtG(i.nutrients.protein)} protein${fibre} · ${fmtInt(i.nutrients.kcal)} kcal`;
}

/** Adds ideas to the log, with one Undo for all of them. */
function useAddIdeas(day: string, meal: Meal) {
  const { showToast } = useAppData();
  return async (ideas: Idea[]) => {
    const ids: string[] = [];
    for (const i of ideas) ids.push(await addEntry(entryFields({ kind: "food", food: i.food }, i.amount, day, meal)));
    showToast(`Added ${ideas.map((i) => i.food.name).join(" + ")}`, { label: "Undo", run: () => void Promise.all(ids.map(deleteEntry)) });
  };
}

/** The card on Today. "Plan my day" opens the whole-day plan (DayPlan.tsx). */
export function IdeasCard({ day, meal, left, onPlanDay }: { day: string; meal: Meal; left: Left; onPlanDay: () => void }) {
  const { catalog, profile } = useAppData();
  const [open, setOpen] = useState(false);
  const [diet] = useDietFilter();
  const add = useAddIdeas(day, meal);
  const dislikes = profile?.dislikes ?? [];
  const done = left.protein <= 0.5 && left.fiber <= 0.5;
  const [turn, setTurn] = useState(0);
  const pairs = ideaPairs(catalog.foods, left, diet, dislikes);
  const pair = pairs.length ? pairs[turn % pairs.length] : [];
  const sum = (pick: (i: Idea) => number) => pair.reduce((s, i) => s + pick(i), 0);

  return (
    <section className="ideas-card stack-sm" aria-labelledby="ideas-title">
      <div className="spread">
        <h2 className="h2" id="ideas-title">What can I eat?</h2>
        <div className="row">
          <button type="button" className="btn btn-sm" onClick={onPlanDay}>
            Plan my day
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}>
            More ideas
          </button>
        </div>
      </div>
      {done ? (
        <p>Protein and fibre are reached for today. Nice.</p>
      ) : pair.length === 0 ? (
        <p>{left.kcal < 60 ? "Your calories for today are used up. Tomorrow is a new day." : "No idea fits right now. Try other foods under More ideas."}</p>
      ) : (
        <>
          <p className="small">{openText(left)}</p>
          <button
            type="button"
            key={pair.map((i) => i.food.id).join()}
            className="idea-pair plate"
            onClick={() => void add(pair)}
            aria-label={`Add ${pair.map((i) => i.food.name).join(" and ")}`}
          >
            <span className="idea-pictures">
              {pair.map((i) => (
                <FoodPicture key={i.food.id} foodId={i.food.id} n={i.food.per100g} size={46} />
              ))}
            </span>
            <b className="idea-name">{pair.map((i) => i.food.name).join(" + ")}</b>
            <span className="idea-numbers">
              <span className="small line">
                {pair.map((i) => amountLabel({ kind: "food", food: i.food }, i.amount)).join(" + ")}
              </span>
              <span className="small line">
                {fmtG(sum((i) => i.nutrients.protein))} protein, {fmtG(sum((i) => i.nutrients.fiber ?? 0))} fibre · {fmtInt(sum((i) => i.nutrients.kcal))} kcal
              </span>
            </span>
            <span className="idea-plus">
              <PlusIcon size={22} />
            </span>
          </button>
          {pairs.length > 1 && (
            <button type="button" className="btn btn-sm idea-turn" onClick={() => setTurn((t) => t + 1)}>
              <TurnIcon size={18} /> Another idea
            </button>
          )}
        </>
      )}
      {open && <IdeasSheet left={left} onAdd={(i) => void add([i])} onClose={() => setOpen(false)} />}
    </section>
  );
}

/** The whole list, the diet filter, and the foods people do not eat. */
function IdeasSheet({ left, onAdd, onClose }: { left: Left; onAdd: (i: Idea) => void; onClose: () => void }) {
  const { catalog, profile, showToast } = useAppData();
  const [diet, setDiet] = useDietFilter();
  const dislikes = profile?.dislikes ?? [];
  const ideas = foodIdeas(catalog.foods, left, diet, dislikes, 10);
  const save = (list: string[]) => void updateProfile({ dislikes: list });
  const hiddenFoods = dislikes.filter((id) => catalog.foodsById.has(id));

  return (
    <Sheet title="What can I eat?" onClose={onClose} tall>
      <p>{ideas.length ? openText(left) : left.kcal < 60 ? "Your calories for today are used up." : "Nothing fits right now. Switch a group back on, or change the filter."}</p>
      <DietFilterBar filter={diet} onChange={setDiet} />
      <ul className="list idea-list">
        {ideas.map((i) => (
          <li key={i.food.id} className="idea-row">
            <button type="button" className="list-row" onClick={() => { onAdd(i); onClose(); }} aria-label={`Add ${i.food.name}`}>
              <FoodPicture foodId={i.food.id} n={i.food.per100g} />
              <span className="grow">
                <span className="title">{i.food.name}</span>
                <span className="sub line">{amountLabel({ kind: "food", food: i.food }, i.amount)}</span>
                <span className="sub line">{gives(i)}</span>
              </span>
              <PlusIcon />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Not for me: ${i.food.name}`}
              onClick={() => {
                save([...dislikes, i.food.id]);
                showToast(`${i.food.name} will not be suggested`, { label: "Undo", run: () => save(dislikes) });
              }}
            >
              <CloseIcon size={18} />
            </button>
          </li>
        ))}
      </ul>
      <div className="field">
        <span className="field-label">Groups I don't eat</span>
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
      </div>
      {hiddenFoods.length > 0 && (
        <button type="button" className="link-btn" onClick={() => save(dislikes.filter((d) => !hiddenFoods.includes(d)))}>
          Show the {hiddenFoods.length} hidden food{hiddenFoods.length === 1 ? "" : "s"} again
        </button>
      )}
      <p className="small muted">Ideas from your food list, worked out on this phone. Normal portions, so they are about right. Not a diet plan.</p>
    </Sheet>
  );
}
