/**
 * Me.tsx - your numbers and your data:
 *  - your daily targets and how they are made
 *  - edit your details (body, goal, units) and set your own targets (calories, protein, fat, fibre)
 *  - supplements (optional: tablets you take, counted with your food on Today)
 *  - weight, waist check, appearance (light/dark)
 *  - your data: export a backup, import one, delete everything (GDPR: it is your data)
 *  - about: data sources and licences
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import { db, deleteAllData, exportAll, importAll, requestPersistentStorage, saveProfile, updateProfile } from "../db";
import { formatDay, todayKey } from "../lib/dates";
import { fmtG, fmtInt } from "../lib/format";
import { RULES, checkOverrides, computeTargets } from "../lib/targets";
import { getThemeChoice, setThemeChoice, type ThemeChoice } from "../lib/theme";
import { NO_OVERRIDES, type TargetOverrides } from "../lib/types";
import { formatWeight } from "../lib/units";
import { profileToBody, unitsOf, useAppData } from "../state/AppData";
import { DownloadIcon, ScaleIcon, TrashIcon, UploadIcon } from "../components/Icons";
import { NumberField, Segmented, Sheet } from "../components/ui";
import { BodyFields, bodyErrors, draftFromProfile, draftToBody, GoalFields, type ProfileDraft } from "./ProfileFields";
import { SupplementsCard } from "./Supplements";
import { TargetsSummary } from "./TargetsSummary";
import { WaistCard } from "./WaistCard";
import { WeightSheet } from "./WeightSheet";

export function Me() {
  const { profile, targets, showToast } = useAppData();
  const [editing, setEditing] = useState(false);
  const [editingTargets, setEditingTargets] = useState(false);
  const [weighing, setWeighing] = useState(false);
  const [theme, setTheme] = useState<ThemeChoice>(getThemeChoice);
  const fileInput = useRef<HTMLInputElement>(null);
  const lastWeight = useLiveQuery(() => db.weights.orderBy("date").last(), []);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    // ask once whether the browser already protects our storage
    navigator.storage?.persisted?.().then(setPersisted, () => setPersisted(false));
  }, []);
  if (!profile || !targets) return null;

  /** Downloads everything as a JSON file. */
  async function exportData() {
    const data = await exportAll();
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gramometer-backup-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Backup downloaded. Keep it somewhere safe (it has your weight and food log).");
  }

  /** Reads a backup file chosen by the person. */
  async function importData(file: File) {
    try {
      const result = await importAll(JSON.parse(await file.text()));
      showToast(`Imported ${result.entries} entries, ${result.foods} foods, ${result.recipes} dishes, ${result.supplements} supplements.`);
    } catch (e) {
      window.alert(e instanceof SyntaxError ? "This file is not a valid backup (it is not JSON)." : (e as Error).message);
    }
  }

  /** Deletes everything after a clear warning; the app goes back to the welcome steps. */
  async function deleteEverything() {
    const ok = window.confirm(
      "Delete ALL your data on this phone: profile, food log, drinks, weights, waist, favourites, your foods, dishes and supplements? This can not be undone. Export a backup first if you want to keep it.",
    );
    if (!ok) return;
    await deleteAllData();
  }

  return (
    <div className="screen">
      <header className="screen-header">
        <h1 className="h1">Me</h1>
        <button type="button" className="btn btn-sm" onClick={() => setEditing(true)}>
          Edit my details
        </button>
      </header>

      <section className="card">
        <TargetsSummary
          targets={targets}
          body={profileToBody(profile)}
          weightUnit={unitsOf(profile).weightUnit}
          action={
            <button type="button" className="btn btn-sm" onClick={() => setEditingTargets(true)}>
              Change my targets
            </button>
          }
        />
      </section>

      <SupplementsCard />

      <section className="card stack-sm">
        <div className="spread">
          <h2 className="h3">Weight</h2>
          <button type="button" className="btn btn-sm" onClick={() => setWeighing(true)}>
            <ScaleIcon size={18} /> Log weight
          </button>
        </div>
        <p className="ink-2">
          {lastWeight ? (
            <>
              Last: <b>{formatWeight(lastWeight.kg, unitsOf(profile).weightUnit)}</b> on {formatDay(lastWeight.date)}. Your targets use this weight.
            </>
          ) : (
            "No weight logged yet."
          )}
        </p>
      </section>

      <WaistCard />

      <section className="card stack-sm">
        <h2 className="h3">Appearance</h2>
        <Segmented
          label="Colours"
          hideLabel
          value={theme}
          onChange={(v) => {
            setTheme(v);
            setThemeChoice(v);
          }}
          options={[
            { value: "system", label: "Like my phone" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
        />
      </section>

      <section className="card stack">
        <div>
          <h2 className="h3">Your data</h2>
          <p className="small ink-2">
            Everything is stored only in this browser on this phone. Nothing is sent anywhere. If you clear the browser's
            data, it is gone, so export a backup now and then.
          </p>
        </div>
        <p className="small">
          {persisted ? (
            <>Storage is protected: the browser will not clean it up when space is low.</>
          ) : (
            <>
              The browser may clean up this storage when the phone is low on space.{" "}
              <button
                type="button"
                className="link-btn"
                onClick={async () => {
                  const ok = await requestPersistentStorage();
                  setPersisted(ok);
                  showToast(ok ? "Storage is now protected." : "The browser said no. Installing the app on the home screen usually helps.");
                }}
              >
                Ask it to keep the data
              </button>
            </>
          )}
        </p>
        <div className="grid-2">
          <button type="button" className="btn btn-sm" onClick={() => void exportData()}>
            <DownloadIcon size={18} /> Export backup
          </button>
          <button type="button" className="btn btn-sm" onClick={() => fileInput.current?.click()}>
            <UploadIcon size={18} /> Import backup
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void importData(file);
            e.target.value = "";
          }}
        />
        <p className="small muted">Only want to clear logged food? Use "Clear" on Today: it keeps your profile.</p>
        <button type="button" className="btn btn-sm btn-danger" onClick={() => void deleteEverything()}>
          <TrashIcon size={18} /> Delete all my data
        </button>
      </section>

      <section className="card stack-sm small ink-2">
        <h2 className="h3" style={{ color: "var(--ink)" }}>
          About Gramometer
        </h2>
        <p>A meter for your grams: a calorie, protein and fibre tracker with home-cooked food built in.</p>
        <p>
          <b>Not medical advice.</b> Targets are estimates for healthy adults, kept inside safe limits (never under{" "}
          {RULES.kcalFloor.female} kcal for women or {RULES.kcalFloor.male} kcal for men, at most 0.75 kg a week).
        </p>
        <p>
          Food data: USDA FoodData Central, SR Legacy (public domain). Packed German products: data from{" "}
          <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">
            Open Food Facts
          </a>
          , available under the{" "}
          <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">
            Open Database License
          </a>
          . Home dishes: estimates of typical home recipes.
        </p>
        <p className="muted">Version {__APP_VERSION__}</p>
      </section>

      {editing && <EditProfileSheet onClose={() => setEditing(false)} />}
      {editingTargets && <TargetsSheet onClose={() => setEditingTargets(false)} />}
      {weighing && <WeightSheet onClose={() => setWeighing(false)} />}
    </div>
  );
}

/** Edit body, goal and units; shows the new calorie target live before saving. */
function EditProfileSheet({ onClose }: { onClose: () => void }) {
  const { profile, showToast } = useAppData();
  const [draft, setDraft] = useState<ProfileDraft>(() => draftFromProfile(profile!));
  const body = draftToBody(draft, profile?.targets ?? NO_OVERRIDES);
  const preview = body ? computeTargets(body) : null;
  const hasErrors = Object.keys(bodyErrors(draft)).length > 0;

  /** Saves the profile (and the weight for today, because you just typed it). */
  async function save() {
    if (!body || !profile) return;
    await saveProfile(
      {
        sex: draft.sex,
        birthYear: draft.birthYear!,
        heightCm: draft.heightCm!,
        weightKg: draft.weightKg!,
        heightUnit: draft.heightUnit,
        weightUnit: draft.weightUnit,
        activity: draft.activity,
        goal: draft.goal,
        rateKgPerWeek: draft.rateKgPerWeek,
        targets: profile.targets ?? NO_OVERRIDES,
        acceptedNoticeAt: profile.acceptedNoticeAt,
      },
      todayKey(),
    );
    onClose();
    showToast("Saved. Your targets are updated.");
  }

  return (
    <Sheet
      title="My details"
      onClose={onClose}
      tall
      footer={
        <button type="button" className="btn btn-primary btn-block" onClick={() => void save()} disabled={hasErrors}>
          Save
          {preview ? ` (${fmtInt(preview.kcal)} kcal a day)` : ""}
        </button>
      }
    >
      <BodyFields draft={draft} onChange={setDraft} showErrors />
      <GoalFields draft={draft} onChange={setDraft} />
    </Sheet>
  );
}

/**
 * Your own targets: calories, protein, fat and fibre. An empty box means "use the app's suggestion".
 * Carbs always take the calories left over. Hard limits block saving (red); unusual numbers only warn (yellow).
 */
function TargetsSheet({ onClose }: { onClose: () => void }) {
  const { profile, targets, showToast } = useAppData();
  const [draft, setDraft] = useState<TargetOverrides>(() => ({ ...(profile?.targets ?? NO_OVERRIDES) }));
  if (!profile || !targets) return null;
  const preview = computeTargets({ ...profileToBody(profile), overrides: draft });
  const check = checkOverrides(draft, targets, profile.sex);
  const s = targets.suggested;
  const set = (key: keyof TargetOverrides, v: number | null) => setDraft((d) => ({ ...d, [key]: v }));

  /** Saves your own targets (only the profile; the weight log is not touched). */
  async function save() {
    if (check.errors.length > 0) return;
    await updateProfile({ targets: draft });
    onClose();
    showToast("Your targets are saved.");
  }

  return (
    <Sheet
      title="My targets"
      onClose={onClose}
      tall
      footer={
        <>
          <button type="button" className="btn" onClick={() => setDraft({ ...NO_OVERRIDES })}>
            Use suggestions
          </button>
          <button type="button" className="btn btn-primary grow" onClick={() => void save()} disabled={check.errors.length > 0}>
            Save
          </button>
        </>
      }
    >
      <p className="small ink-2">
        Leave a box empty to use the app's suggestion (shown in grey). Carbs always get the calories that are left, so
        everything adds up.
      </p>
      <div className="grid-2">
        <NumberField label="Calories" unit="kcal" integer value={draft.kcal} onChange={(v) => set("kcal", v)} placeholder={String(s.kcal)} />
        <NumberField label="Protein" unit="g" value={draft.protein} onChange={(v) => set("protein", v)} placeholder={String(s.protein)} />
        <NumberField label="Fat" unit="g" value={draft.fat} onChange={(v) => set("fat", v)} placeholder={String(s.fat)} />
        <NumberField label="Fibre" unit="g" value={draft.fiber} onChange={(v) => set("fiber", v)} placeholder={String(s.fiber)} />
      </div>
      <div className="card flat stack-sm">
        <h3 className="h3">Your targets with these numbers</h3>
        <dl className="kv">
          <dt>Calories</dt>
          <dd>{fmtInt(preview.kcal)} kcal</dd>
          <dt>Protein</dt>
          <dd>
            {fmtG(preview.protein)} ({preview.proteinPerKg.toFixed(1)} g per kg)
          </dd>
          <dt>Fat</dt>
          <dd>{fmtG(preview.fat)}</dd>
          <dt>Fibre</dt>
          <dd>{fmtG(preview.fiber)}</dd>
          <dt>Carbs (what is left)</dt>
          <dd>{fmtG(preview.carbs)}</dd>
        </dl>
      </div>
      {check.errors.length > 0 && (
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
      <p className="small muted">
        Hard limits: calories never under {fmtInt(RULES.kcalFloor[profile.sex])} kcal (the safe minimum), protein 20 to 400 g,
        fat 10 to 300 g, fibre 10 to 100 g.
      </p>
    </Sheet>
  );
}
