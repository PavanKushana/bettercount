/**
 * WeightSheet.tsx - log today's weight, in your chosen unit (kg, pounds or stone).
 * The newest weight also updates your targets (lighter body = a little less energy burned),
 * so the targets always fit the body you have now.
 */
import { useState } from "react";
import { logWeight } from "../db";
import { todayKey } from "../lib/dates";
import { formatWeight } from "../lib/units";
import { unitsOf, useAppData } from "../state/AppData";
import { Sheet } from "../components/ui";
import { WeightInput } from "./ProfileFields";
import { WeightRuler } from "./StartPictures";

export function WeightSheet({ onClose }: { onClose: () => void }) {
  const { profile, showToast } = useAppData();
  const { weightUnit } = unitsOf(profile);
  const [kg, setKg] = useState<number | null>(profile?.weightKg ?? null);
  const [dragged, setDragged] = useState(0); // counts drags: a new number puts the dragged value into the pound boxes
  const valid = kg !== null && kg >= 30 && kg <= 300;

  /** Saves the weight for today (kept in kg inside the app). */
  async function save() {
    if (!valid) return;
    await logWeight(todayKey(), Math.round(kg * 10) / 10);
    onClose();
    showToast(`Saved ${formatWeight(kg, weightUnit)} for today. Targets updated.`);
  }

  return (
    <Sheet
      title="Today's weight"
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary btn-block" onClick={save} disabled={!valid}>
          Save
        </button>
      }
    >
      <WeightInput
        key={weightUnit === "kg" ? "kg" : `${weightUnit}-${dragged}`}
        kg={kg}
        unit={weightUnit}
        onChange={setKg}
        error={kg !== null && !valid ? "Between 30 and 300 kg (66 to 661 lb)" : undefined}
      />
      <WeightRuler
        kg={kg}
        unit={weightUnit}
        onChange={(v) => {
          setKg(Math.round(v * 100) / 100);
          setDragged((n) => n + 1);
        }}
      />
      <p className="small muted">
        Weight goes up and down by 1 to 2 kg from day to day (water, salt, food in the stomach). Look at the trend over
        weeks, not single days. Weigh in the morning, before breakfast.
      </p>
    </Sheet>
  );
}
