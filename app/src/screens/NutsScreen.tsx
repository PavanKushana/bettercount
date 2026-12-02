/**
 * NutsScreen.tsx - nuts and seeds by the teaspoon, the tablespoon, the handful or 100 g.
 *
 * Pick one from the shelf, and the amount lies on a plate, drawn nut by nut. Press and hold the plate to pour more, drag the ruler,
 * or tap a measure. Below: what is in that amount, how it compares with the others, and what is good to know.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { addEntry, deleteEntry } from "../db";
import { entryFields } from "../lib/amount";
import { mealForTime, todayKey } from "../lib/dates";
import { fmtInt, fmtQty } from "../lib/format";
import { motionAllowed } from "../lib/motion";
import {
  drawnCount,
  fmtNutValue,
  gramsPerDrawn,
  logAmount,
  measuresOf,
  notesFor,
  NUT_KEYS,
  NUTS,
  nutValue,
  piecesText,
  ranking,
  spoonText,
  startGrams,
  type CompareBy,
  type MeasureId,
  type NutGroup,
  type NutItem,
  type NutKey,
} from "../lib/nuts";
import { SOURCES } from "../lib/sources";
import { useAppData } from "../state/AppData";
import { FavouriteButton } from "../components/FavouriteButton";
import { ChevronLeft, PlusIcon } from "../components/Icons";
import { CutNumber } from "../components/CutText";
import { PlateRuler } from "../components/PlateRuler";
import { Segmented } from "../components/ui";
import { NutArt } from "../pictures/NutArt";
import { NutPlate } from "../pictures/NutPlate";
import { mealLabel } from "./LogSheets";

type Shelf = "main" | NutGroup;
const SHELVES: { value: Shelf; label: string }[] = [
  { value: "main", label: "Nuts + seeds" },
  { value: "seeds", label: "Seeds" },
  { value: "nuts", label: "Nuts" },
  { value: "butters", label: "Butters" },
  { value: "spices", label: "Spice seeds" },
];
/** What is on a shelf. The first one mixes nuts and seeds; butters and spices have their own. */
const onShelf = (shelf: Shelf) => NUTS.filter((n) => (shelf === "main" ? n.group === "seeds" || n.group === "nuts" : n.group === shelf));

const MAX_GRAMS = 150;
const POUR_GRAMS = 16; // a second, while the picture is held

/** The numbers shown as tiles, in this order. */
const TILES: NutKey[] = ["protein", "fiber", "fat", "omega3", "iron", "calcium", "magnesium", "zinc", "vitE"];

export function NutsScreen({ onBack, onOpenFood }: { onBack: () => void; onOpenFood: (foodId: string) => void }) {
  const { catalog, targets, microTargets, showToast } = useAppData();
  const [shelf, setShelf] = useState<Shelf>("main");
  const [art, setArt] = useState(NUTS[0].art);
  const item = NUTS.find((n) => n.art === art) ?? NUTS[0];
  const [kind, setKind] = useState(0);
  const variant = item.variants[Math.min(kind, item.variants.length - 1)];
  const [measure, setMeasure] = useState<MeasureId | null>("tbsp");
  const [grams, setGrams] = useState(() => startGrams(item, variant));
  const poured = useRef(grams); // the exact amount while pouring; the screen shows whole grams
  const food = catalog.foodsById.get(variant.foodId);
  const measures = measuresOf(item, variant);
  const shelfRow = useRef<HTMLDivElement>(null);
  // the chosen one is always in sight on the shelf, also when it was picked in the ranking
  useEffect(() => {
    const row = shelfRow.current;
    const chosen = row?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (row && chosen) row.scrollTo({ left: chosen.offsetLeft - row.clientWidth / 2 + chosen.clientWidth / 2, behavior: "smooth" });
  }, [art, shelf]);

  /** Sets an amount, and the measure it belongs to (none when it was dragged or poured). */
  function setAmount(g: number, m: MeasureId | null) {
    poured.current = g;
    setGrams(g);
    setMeasure(m);
  }
  function chooseNut(next: NutItem) {
    const v = next.variants[0];
    setArt(next.art);
    setKind(0);
    const g = startGrams(next, v);
    setAmount(g, measuresOf(next, v).find((m) => m.grams === g)?.id ?? null);
  }
  function chooseKind(index: number) {
    setKind(index);
    const same = measuresOf(item, item.variants[index]).find((m) => m.id === measure);
    if (same) setAmount(same.grams, same.id);
  }
  function chooseShelf(next: Shelf) {
    setShelf(next);
    const list = onShelf(next);
    if (!list.some((n) => n.art === art)) chooseNut(list[0]);
  }
  function pour(seconds: number) {
    poured.current = Math.min(poured.current + seconds * POUR_GRAMS, MAX_GRAMS);
    const whole = Math.round(poured.current);
    if (whole !== grams) {
      setGrams(whole);
      setMeasure(null);
    }
  }

  if (!food) return null;
  const kcal = nutValue(variant, food, "kcal", grams) ?? 0;
  const pieces = piecesText(variant, grams);
  const amountText = `${fmtQty(grams)} g`;
  const plainName = item.name.toLowerCase();
  const otherNames = food.aliases.filter((a) => !plainName.includes(a) && !a.includes(plainName.replace(/s$/, ""))).slice(0, 3);

  /** "8% of your day": how much of a daily target or reference this amount is. */
  function shareOfDay(key: NutKey, value: number): string | null {
    const day =
      key === "protein" ? targets?.protein : key === "fiber" ? targets?.fiber : key === "fat" ? targets?.fat
      : key === "iron" ? microTargets?.iron.reference : key === "calcium" ? microTargets?.calcium.reference : undefined;
    return day ? `${Math.round((value / day) * 100)}% of your day` : null;
  }

  /** Logs the amount for now, with Undo. */
  async function add() {
    if (!food) return;
    const meal = mealForTime();
    const id = await addEntry(entryFields({ kind: "food", food }, logAmount(food, grams), todayKey(), meal));
    showToast(`Added ${food.name}, ${amountText}, to ${mealLabel(meal).toLowerCase()}`, { label: "Undo", run: () => void deleteEntry(id) });
  }

  return (
    <div className="screen nuts">
      <header className="screen-header">
        <button type="button" className="icon-btn" aria-label="Back to foods" onClick={onBack}>
          <ChevronLeft />
        </button>
        <h1 className="h2 grow">Nuts and seeds</h1>
        <FavouriteButton refId={food.id} name={food.name} />
      </header>

      <div className="nuts-pick">
        <div className="chips slide" role="radiogroup" aria-label="Shelf">
          {SHELVES.map((s) => (
            <button key={s.value} type="button" role="radio" className="chip" aria-checked={shelf === s.value} onClick={() => chooseShelf(s.value)}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="nuts-shelf" role="radiogroup" aria-label="Pick one" ref={shelfRow}>
          {onShelf(shelf).map((n) => (
            <button key={n.art} type="button" role="radio" className="shelf-nut" aria-checked={n.art === art} onClick={() => chooseNut(n)}>
              <NutArt art={n.art} size={42} />
              {n.name}
            </button>
          ))}
        </div>
      </div>

      <div className="nuts-left">
        <div className="nuts-title">
          <div>
            <h2 className="h1">{item.name}</h2>
            {otherNames.length > 0 && <p className="small muted">also: {otherNames.join(", ")}</p>}
          </div>
          <p className="nuts-amount">
            <CutNumber className="nuts-kcal" value={kcal} format={fmtInt} />
            <span className="line small ink-2">kcal in {amountText}</span>
          </p>
        </div>
        <div className="measure-row" role="radiogroup" aria-label="Amount">
          {measures.map((m) => (
            <button key={m.id} type="button" role="radio" className="measure" aria-checked={measure === m.id} onClick={() => setAmount(m.grams, m.id)}>
              {m.label}
              <small>{m.id === "100" ? `${fmtInt(food.per100g.kcal)} kcal` : `${fmtQty(m.grams)} g`}</small>
            </button>
          ))}
        </div>
        <div className="nuts-stage">
          <NutPlate
            art={item.art}
            count={drawnCount(item, variant, grams)}
            gramsEach={gramsPerDrawn(item, variant)}
            rings={measures.map((m) => ({ label: m.id === "handful" ? "handful" : m.label, grams: m.grams }))}
            label={`${amountText} of ${item.name.toLowerCase()}${pieces ? `, ${pieces}` : ""}`}
            active={measures.find((m) => m.id === measure)?.grams}
            onPour={pour}
          />
        </div>
        <p className="nuts-hint">{pieces ? `${amountText} is ${pieces}. ` : ""}Hold the plate to pour.</p>
        <PlateRuler
          label="Amount ruler" value={grams} start={grams} min={0.5} max={MAX_GRAMS} step={0.5} bigEvery={10}
          text={(v) => `${fmtQty(v)} g`} mark={(v) => String(v)} onChange={(v) => setAmount(v, measures.find((m) => Math.abs(m.grams - v) < 0.01)?.id ?? null)}
        />
        {item.variants.length > 1 && (
          <Segmented
            label="Kind" hideLabel value={String(kind)} onChange={(v) => chooseKind(Number(v))}
            options={item.variants.map((v, i) => ({ value: String(i), label: v.label }))}
          />
        )}
        <button type="button" className="btn btn-primary btn-block" onClick={() => void add()}>
          <PlusIcon size={20} /> Add {amountText} to {mealLabel(mealForTime()).toLowerCase()}
        </button>
      </div>

      <div className="nuts-right">
        <div className="nut-numbers">
          {TILES.map((key) => {
            const info = NUT_KEYS.find((k) => k.key === key)!;
            const value = nutValue(variant, food, key, grams);
            const share = value === null ? null : shareOfDay(key, value);
            return (
              <div className="nut-number" key={key}>
                <div className="label">{info.label}{key === "omega3" && variant.omega3All ? " *" : ""}</div>
                <div className="value">
                  {value === null ? <small>not known</small> : <>{fmtNutValue(value)} <small>{info.unit}</small></>}
                </div>
                {share && <div className="label muted">{share}</div>}
              </div>
            );
          })}
        </div>
        <button type="button" className="link-btn" onClick={() => onOpenFood(food.id)}>
          All numbers of {food.name}, per 100 g
        </button>

        <Compare shelf={shelf} chosen={item.art} onChoose={chooseNut} />

        <section className="card stack" aria-labelledby="know-title">
          <h2 className="h3" id="know-title">Good to know</h2>
          <ul className="know-list">
            {notesFor(item).map((n) => (
              <li key={n.text}>
                {n.text}{" "}
                <a className="source-chip" href={SOURCES[n.source].url} target="_blank" rel="noreferrer">
                  {SOURCES[n.source].short}
                </a>
              </li>
            ))}
            <li>{spoonText(variant)}</li>
          </ul>
          <p className="small muted">
            Numbers: USDA FoodData Central, SR Legacy. No advice, only what is in it.
            {variant.omega3All && " * USDA lists all 18:3 fats together for this one, so a small part may not be omega-3."}
          </p>
        </section>
      </div>
    </div>
  );
}

// ---------- comparing ----------

const FEW = 7;

/** "Which one has the most ...?": a ranking whose rows glide to their new place. */
function Compare({ shelf, chosen, onChoose }: { shelf: Shelf; chosen: string; onChoose: (n: NutItem) => void }) {
  const { catalog } = useAppData();
  const [key, setKey] = useState<NutKey>("protein");
  const [by, setBy] = useState<CompareBy>("tbsp");
  const [all, setAll] = useState(false);
  const items = useMemo(() => onShelf(shelf), [shelf]);
  const spoonsOnly = shelf === "butters" || shelf === "spices";
  const compareBy: CompareBy = spoonsOnly && by === "handful" ? "tbsp" : by;
  const { rows, unknown } = useMemo(() => ranking(items, catalog.foodsById, key, compareBy), [items, catalog.foodsById, key, compareBy]);
  const info = NUT_KEYS.find((k) => k.key === key)!;
  const most = rows[0]?.value || 1;
  const list = useRef<HTMLOListElement>(null);
  useGlide(list);
  // the chosen one is always shown, also when it is far down
  const chosenAt = rows.findIndex((r) => r.item.art === chosen);
  const shown = all ? rows : rows.filter((_r, i) => i < FEW || i === chosenAt);

  return (
    <section className="card stack" aria-labelledby="compare-title">
      <h2 className="h3" id="compare-title">Which one has the most?</h2>
      <div className="chips" role="radiogroup" aria-label="Compare by nutrient">
        {NUT_KEYS.map((k) => (
          <button key={k.key} type="button" role="radio" className="chip" aria-checked={key === k.key} onClick={() => setKey(k.key)}>
            {k.label}
          </button>
        ))}
      </div>
      <Segmented
        label="Compare for" hideLabel value={compareBy} onChange={setBy}
        options={[
          { value: "tbsp" as CompareBy, label: "1 tbsp" },
          ...(spoonsOnly ? [] : [{ value: "handful" as CompareBy, label: "Handful" }]),
          { value: "100" as CompareBy, label: "100 g" },
        ]}
      />
      <ol className="rank-list" ref={list}>
        {shown.map((r) => (
          <li key={r.item.art} data-id={r.item.art}>
            <button type="button" className="rank-row" aria-pressed={r.item.art === chosen} onClick={() => onChoose(r.item)}>
              <NutArt art={r.item.art} size={32} />
              <span className="rank-name">
                {rows.indexOf(r) + 1}. {r.item.name}
                {key === "omega3" && r.variant.omega3All ? " *" : ""}
              </span>
              <span className="rank-value">
                <b>{fmtNutValue(r.value)}</b> {info.unit}
              </span>
              <span className="rank-bar" aria-hidden="true">
                <i style={{ width: `${Math.max((r.value / most) * 100, 1)}%` } as CSSProperties} />
              </span>
            </button>
          </li>
        ))}
      </ol>
      {rows.length > FEW && (
        <button type="button" className="link-btn" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
      {unknown > 0 && <p className="small muted">{unknown} left out: the source has no number for them.</p>}
      {key === "omega3" && rows.some((r) => r.variant.omega3All) && (
        <p className="small muted">* USDA lists all 18:3 fats together for these, so a small part may not be omega-3.</p>
      )}
    </section>
  );
}

/** When the rows of a list change places, every row glides from its old place to the new one. */
function useGlide(list: React.RefObject<HTMLElement | null>) {
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const now = new Map<string, number>();
    list.current?.querySelectorAll<HTMLElement>("[data-id]").forEach((row) => {
      const id = row.dataset.id!;
      const top = row.offsetTop;
      const before = tops.current.get(id);
      if (before !== undefined && before !== top && motionAllowed()) {
        row.animate([{ transform: `translateY(${before - top}px)` }, { transform: "none" }], { duration: 600, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
      }
      now.set(id, top);
    });
    tops.current = now;
  });
}
