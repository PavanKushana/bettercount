/**
 * Supplements.tsx - your supplements (tablets, capsules, drops), in Me > Supplements.
 *
 * Supplements are optional. If you add none, the app never shows them: Today only shows the
 * supplement chips once this list has something in it.
 *
 * You type each one in from its pack: what one dose is ("1 tablet") and how much iron, calcium,
 * vitamin B12 and vitamin D one dose has. Vitamin D can be typed in µg or IU (1 µg = 40 IU),
 * because German packs often print both and some only print IU.
 */
import { useState } from "react";
import { deleteSupplement, newId, saveSupplement } from "../db";
import { checkSupplement, emptyMicros, fmtMicro, iuToMicrograms, MICRO_KEYS, microgramsToIu, type MicroKey } from "../lib/micros";
import type { Micros, Supplement } from "../lib/types";
import { useAppData } from "../state/AppData";
import { PlusIcon, TrashIcon } from "../components/Icons";
import { NumberField, Segmented, Sheet } from "../components/ui";

/** Short names for the one-line summary (inside a sentence, so lower case where it reads better). */
const SHORT_NAME: Record<MicroKey, string> = { iron: "iron", calcium: "calcium", b12: "B12", vitD: "vitamin D" };

/** "25 µg vitamin D, 4 µg B12" - what one dose has, in one short line. */
export function doseSummary(perDose: Micros): string {
  const parts = MICRO_KEYS.filter((k) => perDose[k] > 0).map((k) => `${fmtMicro(perDose[k], k)} ${SHORT_NAME[k]}`);
  return parts.length > 0 ? parts.join(", ") : "nothing tracked";
}

/** The card in Me: the list of your supplements and the Add button. */
export function SupplementsCard() {
  const { supplements } = useAppData();
  const [editing, setEditing] = useState<Supplement | "new" | null>(null);
  return (
    <section className="card stack-sm">
      <div className="spread">
        <h2 className="h3">Supplements</h2>
        <button type="button" className="btn btn-sm" onClick={() => setEditing("new")}>
          <PlusIcon size={18} /> Add
        </button>
      </div>
      {supplements.length === 0 ? (
        <p className="small ink-2">
          Optional. If you take vitamin D, B12, iron or calcium as a tablet, add it here. Then Today shows it so you can
          tap it when you take it, and counts it with your food.
        </p>
      ) : (
        <ul className="list">
          {supplements.map((s) => (
            <li key={s.id}>
              <button type="button" className="list-row" onClick={() => setEditing(s)}>
                <span className="grow">
                  <span className="title" style={{ display: "block" }}>
                    {s.name}
                  </span>
                  <span className="sub">
                    {s.usualDoses === 1 ? s.doseLabel : `${s.usualDoses} x ${s.doseLabel}`} a day · {doseSummary(s.perDose)} per dose
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && <SupplementSheet initial={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

type VitDUnit = "ug" | "iu";

/** Add or edit one supplement. Hard errors block saving; going over an upper limit only warns. */
export function SupplementSheet({ initial, onClose }: { initial?: Supplement; onClose: () => void }) {
  const { microTargets, showToast } = useAppData();
  const [name, setName] = useState(initial?.name ?? "");
  const [doseLabel, setDoseLabel] = useState(initial?.doseLabel ?? "1 tablet");
  const [usualDoses, setUsualDoses] = useState<number | null>(initial?.usualDoses ?? 1);
  // Empty boxes mean "not in this supplement" (saved as 0). The form keeps null so the box can be empty.
  const [values, setValues] = useState<Record<MicroKey, number | null>>(() => {
    const p = initial?.perDose;
    return { iron: p?.iron || null, calcium: p?.calcium || null, b12: p?.b12 || null, vitD: p?.vitD || null };
  });
  const [vitDUnit, setVitDUnit] = useState<VitDUnit>("ug");
  const [tried, setTried] = useState(false);
  if (!microTargets) return null;

  /** The form values as a real dose (µg for vitamin D, whatever unit was picked on screen). */
  const perDose: Micros = { ...emptyMicros() };
  for (const k of MICRO_KEYS) perDose[k] = values[k] ?? 0;
  if (vitDUnit === "iu") perDose.vitD = iuToMicrograms(values.vitD ?? 0);

  const check = checkSupplement({ name, doseLabel, perDose, usualDoses: usualDoses ?? 0 }, microTargets);

  /** Switching µg <-> IU converts the number already typed, so 1000 IU becomes 25 µg, not 1000 µg. */
  function changeVitDUnit(next: VitDUnit) {
    if (next === vitDUnit) return;
    const v = values.vitD;
    if (v !== null) setValues((old) => ({ ...old, vitD: next === "iu" ? microgramsToIu(v) : iuToMicrograms(v) }));
    setVitDUnit(next);
  }

  /** Saves (same id when editing, so past days stay linked). */
  async function save() {
    setTried(true);
    if (check.errors.length > 0) return;
    await saveSupplement({
      id: initial?.id ?? `sup-${newId()}`,
      name: name.trim(),
      doseLabel: doseLabel.trim(),
      usualDoses: usualDoses ?? 1,
      perDose,
    });
    onClose();
    showToast(initial ? "Supplement saved." : "Supplement added. Tap it on Today when you take it.");
  }

  /** Deletes it; days you already took it keep their numbers. */
  async function remove() {
    if (!initial) return;
    if (!window.confirm(`Delete ${initial.name}? Days you already took it keep their numbers.`)) return;
    await deleteSupplement(initial.id);
    onClose();
  }

  const set = (k: MicroKey, v: number | null) => setValues((old) => ({ ...old, [k]: v }));

  return (
    <Sheet
      title={initial ? "Edit supplement" : "New supplement"}
      onClose={onClose}
      tall
      footer={
        <>
          {initial && (
            <button type="button" className="btn btn-danger" onClick={() => void remove()} aria-label={`Delete ${initial.name}`}>
              <TrashIcon size={20} />
            </button>
          )}
          <button type="button" className="btn btn-primary grow" onClick={() => void save()}>
            Save
          </button>
        </>
      }
    >
      <label className="field">
        <span>Name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Vitamin D3 1000 IU" data-autofocus="true" />
      </label>
      <div className="grid-2">
        <label className="field">
          <span>One dose is</span>
          <input className="input" value={doseLabel} onChange={(e) => setDoseLabel(e.target.value)} placeholder="1 tablet" />
        </label>
        <NumberField label="Doses a day" value={usualDoses} onChange={setUsualDoses} />
      </div>

      <div className="card flat stack">
        <div>
          <h3 className="h3">One dose has</h3>
          <p className="small muted">From the pack ("pro Tablette" / "per tablet"). Leave a box empty if it is not in there.</p>
        </div>
        <div className="grid-2">
          <NumberField label="Iron" unit="mg" value={values.iron} onChange={(v) => set("iron", v)} />
          <NumberField label="Calcium" unit="mg" value={values.calcium} onChange={(v) => set("calcium", v)} />
          <NumberField label="Vitamin B12" unit="µg" value={values.b12} onChange={(v) => set("b12", v)} />
          <NumberField label="Vitamin D" unit={vitDUnit === "ug" ? "µg" : "IU"} value={values.vitD} onChange={(v) => set("vitD", v)} />
        </div>
        <Segmented
          label="Vitamin D unit on the pack"
          value={vitDUnit}
          onChange={changeVitDUnit}
          options={[
            { value: "ug", label: "µg (micrograms)" },
            { value: "iu", label: "IU" },
          ]}
        />
        {vitDUnit === "iu" && values.vitD !== null && (
          <p className="small ink-2">
            {values.vitD} IU = {fmtMicro(perDose.vitD, "vitD")} (1 µg = 40 IU)
          </p>
        )}
      </div>

      <p className="small muted">
        Protein powder is not a supplement here: it has calories, so log it as food (Whey protein powder).
      </p>

      {tried && check.errors.length > 0 && (
        <div className="note block" role="alert">
          <span>
            {check.errors.map((e) => (
              <span key={e} style={{ display: "block" }}>
                {e}
              </span>
            ))}
          </span>
        </div>
      )}
      {check.warnings.length > 0 && (
        <div className="note warn" role="status">
          <span>
            {check.warnings.map((w) => (
              <span key={w} style={{ display: "block" }}>
                {w}
              </span>
            ))}
          </span>
        </div>
      )}
    </Sheet>
  );
}
