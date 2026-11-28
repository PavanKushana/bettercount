/**
 * WaistCard.tsx - the waist-to-height check in Me: type your waist, see the ratio on the NICE scale.
 * NICE gives these groups only for a BMI under 35, so above that the card is not shown (see lib/waist.ts).
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { db, logWaist } from "../db";
import { formatDay, todayKey } from "../lib/dates";
import { fmtRatio, WAIST, WAIST_TEXT, waistGroup, waistRatio, type WaistGroup } from "../lib/waist";
import { unitsOf, useAppData } from "../state/AppData";
import { NumberField, Sheet } from "../components/ui";

const CM_PER_INCH = 2.54;

// The drawn scale runs from 0.35 to 0.7; numbers outside stop at its ends
const SCALE = { from: 0.35, to: 0.7 };
const ZONES: { group: WaistGroup; to: number; label: string; range: string; colour: string }[] = [
  { group: "unlisted", to: 0.4, label: "", range: "", colour: "var(--line-strong)" },
  { group: "healthy", to: 0.5, label: "Healthy", range: "0.4 to 0.49", colour: "var(--status-good)" },
  { group: "increased", to: 0.6, label: "Increased", range: "0.5 to 0.59", colour: "var(--status-warning)" },
  { group: "high", to: 0.7, label: "High", range: "0.6 or more", colour: "var(--serious)" },
];

export function WaistCard() {
  const { profile, targets } = useAppData();
  const [editing, setEditing] = useState(false);
  const last = useLiveQuery(() => db.waists.orderBy("date").last(), []);
  if (!profile || !targets || targets.bmi >= WAIST.bmiBelow) return null;

  const inches = unitsOf(profile).heightUnit === "ftin";
  const ratio = last ? waistRatio(last.cm, profile.heightCm) : null;
  const words = ratio === null ? null : WAIST_TEXT[waistGroup(ratio)];
  const size = (cm: number) => (inches ? `${(cm / CM_PER_INCH).toFixed(1)} in` : `${Math.round(cm * 10) / 10} cm`);

  return (
    <section className="card stack-sm" aria-labelledby="waist-title">
      <div className="spread">
        <h2 className="h3" id="waist-title">
          Waist check
        </h2>
        <button type="button" className="btn btn-sm" onClick={() => setEditing(true)}>
          {last ? "New measurement" : "Add my waist"}
        </button>
      </div>
      {ratio !== null && last && words ? (
        <>
          <WaistScale ratio={ratio} title={words.title} />
          <p>
            <b>{words.title}.</b> {words.text}
          </p>
          <p className="small muted">
            {size(last.cm)} on {formatDay(last.date)}. Half your height is {size(profile.heightCm / 2)}.
          </p>
        </>
      ) : (
        <p className="ink-2">
          A simple check next to your BMI: keep your waist under half your height. For you that is under{" "}
          <b>{size(profile.heightCm / 2)}</b>.
        </p>
      )}
      <p className="small muted">Source: NICE guideline NG246, for adults with a BMI under 35. Not for pregnancy. Not medical advice.</p>
      {editing && <WaistSheet inches={inches} lastCm={last?.cm ?? null} onClose={() => setEditing(false)} />}
    </section>
  );
}

/** The scale with a "You" marker. */
function WaistScale({ ratio, title }: { ratio: number; title: string }) {
  const share = (v: number) => Math.min(Math.max((v - SCALE.from) / (SCALE.to - SCALE.from), 0), 1);
  // times 100: flex-grow numbers that add up to less than 1 would not fill the row
  const widths = ZONES.map((z, i) => Math.round((z.to - (i === 0 ? SCALE.from : ZONES[i - 1].to)) * 100));
  return (
    <div className="bmi-scale" role="img" aria-label={`Waist-to-height ratio ${fmtRatio(ratio)}. ${title}.`}>
      <div className="bmi-marker" style={{ left: `${Math.min(Math.max(share(ratio) * 100, 9), 91)}%` }}>
        <span>You {fmtRatio(ratio)}</span>
      </div>
      <div className="bmi-bar">
        {ZONES.map((z, i) => (
          <span key={z.group} style={{ flexGrow: widths[i], flexBasis: 0, background: z.colour }} />
        ))}
      </div>
      <div className="bmi-labels">
        {ZONES.map((z, i) => (
          <span key={z.group} style={{ flexGrow: widths[i] }}>
            {z.label}
            <small>{z.range}</small>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Type the waist, in cm or inches (kept in cm inside the app). */
function WaistSheet({ inches, lastCm, onClose }: { inches: boolean; lastCm: number | null; onClose: () => void }) {
  const { showToast } = useAppData();
  const factor = inches ? CM_PER_INCH : 1;
  const [value, setValue] = useState<number | null>(lastCm === null ? null : Math.round((lastCm / factor) * 10) / 10);
  const cm = value === null ? null : value * factor;
  const valid = cm !== null && cm >= WAIST.minCm && cm <= WAIST.maxCm;

  /** Saves the waist for today. */
  async function save() {
    if (!valid) return;
    await logWaist(todayKey(), Math.round(cm * 10) / 10);
    onClose();
    showToast("Saved your waist for today.");
  }

  return (
    <Sheet
      title="My waist"
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary btn-block" onClick={() => void save()} disabled={!valid}>
          Save
        </button>
      }
    >
      <NumberField
        label="Waist"
        unit={inches ? "in" : "cm"}
        value={value}
        onChange={setValue}
        placeholder={inches ? "33" : "84"}
        error={cm !== null && !valid ? (inches ? "Between 16 and 78 inches" : "Between 40 and 200 cm") : undefined}
      />
      <p className="small muted">
        Find the bottom of your ribs and the top of your hips. Put the tape around your body halfway between them, breathe
        out normally, and measure without pulling the tape tight.
      </p>
    </Sheet>
  );
}
