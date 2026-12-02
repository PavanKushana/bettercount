/**
 * QuickRow.tsx - the row under the number: foods to add with one tap, or to carry up to the body with a finger.
 * Your favourites come first, then what you ate lately, then ideas that fit what is still missing.
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useRef, type PointerEvent } from "react";
import { addEntry, deleteEntry, favouriteIds, recentRefIds } from "../db";
import { amountLabel, amountNutrients, defaultAmount, entryFields, pickableId, pickableName, type Pickable } from "../lib/amount";
import { matchesDiet } from "../lib/diet";
import { fmtInt } from "../lib/format";
import { foodIdeas, type Left } from "../lib/ideas";
import type { Meal } from "../lib/types";
import { useAppData } from "../state/AppData";
import { useDietFilter } from "../components/DietFilterBar";
import { clamp } from "../figure/maths";
import { useStage } from "../figure/Stage";
import { FoodPicture, FoodStack } from "../pictures/FoodStack";
import type { Birth } from "./DayStage";
import { findPickable, mealLabel } from "./LogSheets";

const MOST = 12;
const LIFT_PIXELS = 12; // so far up, and the food is carried

interface Props {
  day: string;
  meal: Meal;
  left: Left;
  birth: React.RefObject<Birth | null>;
}

interface Carry {
  id: string;
  pointer: number;
  x: number;
  y: number;
  ghost: HTMLElement | null;
  from: HTMLElement;
}

/** What the row offers. It keeps its order while you tap (what was added just now does not jump to the front). */
function useQuickItems(left: Left): Pickable[] {
  const { catalog, profile } = useAppData();
  const [diet] = useDietFilter();
  const starred = useLiveQuery(() => favouriteIds(), []);
  const recent = useLiveQuery(() => recentRefIds(), []);
  const dislikes = profile?.dislikes;
  const order = useRef<string[]>([]);
  return useMemo(() => {
    if (!starred || !recent) return []; // not read from the database yet
    const ideas = foodIdeas(catalog.foods, left, diet, dislikes ?? [], MOST).map((i) => i.food.id);
    const wanted = new Set([...starred.slice(0, 6), ...recent, ...ideas]);
    const items = [...order.current.filter((id) => wanted.has(id)), ...[...wanted].filter((id) => !order.current.includes(id))]
      .map((id) => findPickable(catalog, id))
      .filter((p): p is Pickable => p !== null && matchesDiet(p.kind === "food" ? p.food.diet : p.recipe.diet, diet))
      .slice(0, MOST);
    order.current = items.map(pickableId);
    return items;
  }, [catalog, starred, recent, left, diet, dislikes]);
}

export function QuickRow({ day, meal, left, birth }: Props) {
  const { showToast } = useAppData();
  const { world, size } = useStage();
  const items = useQuickItems(left);
  const carry = useRef<Carry | null>(null);
  const carried = useRef(false); // the click after a carry does not count

  /** Adds one normal portion. Its slices start at a point of the stage. */
  async function add(item: Pickable, x: number, y: number) {
    birth.current = { x, y, at: performance.now() };
    if (world) {
      world.gaze = [clamp((x - size.width / 2) / (size.width * 0.4), -1, 1), 0.9];
      window.setTimeout(() => (world.gaze = null), 800);
      world.buzz(12);
    }
    const fields = entryFields(item, defaultAmount(item), day, meal);
    const id = await addEntry(fields);
    showToast(`Added ${fields.name} to ${mealLabel(meal).toLowerCase()}`, { label: "Undo", run: () => void deleteEntry(id) });
  }

  /** The stage on the screen. */
  const stageBox = () => world?.canvas.getBoundingClientRect();

  function onDown(e: PointerEvent<HTMLElement>) {
    const from = (e.target as HTMLElement).closest<HTMLElement>("[data-quick]");
    carried.current = false;
    carry.current = from ? { id: from.dataset.quick!, pointer: e.pointerId, x: e.clientX, y: e.clientY, ghost: null, from } : null;
  }

  function onMove(e: PointerEvent<HTMLElement>) {
    const c = carry.current;
    if (!c || c.pointer !== e.pointerId) return;
    if (!c.ghost) {
      if (c.y - e.clientY < LIFT_PIXELS) return;
      c.ghost = document.createElement("div");
      c.ghost.className = "carry";
      c.ghost.append(c.from.querySelector(".quick-picture")!.cloneNode(true), c.from.querySelector("b")!.cloneNode(true));
      document.body.append(c.ghost);
      c.from.classList.add("down");
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    c.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) rotate(${clamp(e.movementX * 1.4, -18, 18)}deg)`;
    const box = stageBox();
    if (!world || !box) return;
    world.gaze = [clamp((e.clientX - box.left - size.width / 2) / (size.width * 0.4), -1, 1), clamp((e.clientY - box.top - size.height * 0.25) / (size.height * 0.5), -1, 1)];
    world.wake();
  }

  function onEnd(e: PointerEvent<HTMLElement>) {
    const c = carry.current;
    carry.current = null;
    if (!c?.ghost) return;
    carried.current = true;
    c.ghost.remove();
    c.from.classList.remove("down");
    if (world) world.gaze = null;
    const box = stageBox();
    const item = items.find((i) => pickableId(i) === c.id);
    const over = box && e.clientX > box.left && e.clientX < box.right && e.clientY > box.top && e.clientY < box.bottom + 12;
    if (e.type === "pointerup" && item && over) void add(item, e.clientX - box.left, e.clientY - box.top);
  }

  if (items.length === 0) return null;
  return (
    <section className="quick" aria-labelledby="quick-title">
      <div className="spread">
        <h2 className="h3" id="quick-title">
          Add something
        </h2>
        <span className="small muted quick-hint">tap, or carry it up</span>
      </div>
      <div className="quick-row" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd}>
        {items.map((item) => {
          const amount = defaultAmount(item);
          const n = amountNutrients(item, amount);
          const id = pickableId(item);
          return (
            <button
              key={id}
              type="button"
              className="quick-food plate"
              data-quick={id}
              aria-label={`Add ${pickableName(item)}, ${amountLabel(item, amount)}`}
              onClick={(e) => {
                if (carried.current) return;
                const box = stageBox();
                const r = e.currentTarget.getBoundingClientRect();
                void add(item, box ? clamp(r.left + r.width / 2 - box.left, 0, box.width + 60) : 0, box ? Math.min(r.top - box.top, box.height + 30) : 0);
              }}
            >
              <span className="quick-picture">
                <FoodStack n={n} size={52} />
                {item.kind === "food" && <FoodPicture foodId={item.food.id} n={n} size={38} />}
              </span>
              <b>{pickableName(item)}</b>
              <span className="small muted">
                {amountLabel(item, amount)}
                <span className="line">{fmtInt(n.kcal)} kcal</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
