/**
 * AppData.tsx - shares the data every screen needs: your profile, your targets, the food catalog,
 * your supplements and your vitamin and mineral reference values.
 *
 * It uses React "context" (a way to hand data to every screen without passing it through each layer)
 * and Dexie's useLiveQuery: when the database changes, the screens update by themselves.
 * Also holds the "toast": the short message at the bottom ("Added to lunch - Undo").
 */
import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { db } from "../db";
import { buildCatalog, type Catalog } from "../lib/catalog";
import { microTargetsForProfile, type MicroTargets } from "../lib/micros";
import { ageFromBirthYear, computeTargets, type BodyInput, type Targets } from "../lib/targets";
import { NO_OVERRIDES, type Food, type FoodEdit, type Profile, type Recipe, type Supplement } from "../lib/types";
import type { HeightUnit, WeightUnit } from "../lib/units";

interface Toast {
  id: number;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface AppDataValue {
  loading: boolean;
  profile: Profile | undefined;
  targets: Targets | undefined;
  catalog: Catalog;
  supplements: Supplement[]; // empty for people who take none: then the app hides everything about them
  microTargets: MicroTargets | undefined;
  showToast: (text: string, action?: { label: string; run: () => void }, ms?: number) => void;
}

const AppDataContext = createContext<AppDataValue | null>(null);

/** Turns the stored profile into the calculator's input (birth year -> age). */
export function profileToBody(p: Profile, today: Date = new Date()): BodyInput {
  return {
    sex: p.sex,
    age: ageFromBirthYear(p.birthYear, today),
    heightCm: p.heightCm,
    weightKg: p.weightKg,
    activity: p.activity,
    goal: p.goal,
    rateKgPerWeek: p.rateKgPerWeek,
    measuredBurn: p.measuredBurn?.kcal ?? null,
    overrides: p.targets ?? NO_OVERRIDES, // ?? : a profile from an older backup may have no "targets"
  };
}

/** The units a profile shows numbers in (cm and kg when none are saved). */
export function unitsOf(p: Profile | undefined): { heightUnit: HeightUnit; weightUnit: WeightUnit } {
  return { heightUnit: p?.heightUnit ?? "cm", weightUnit: p?.weightUnit ?? "kg" };
}

const NO_FOODS: Food[] = [];
const NO_RECIPES: Recipe[] = [];
const NO_EDITS: FoodEdit[] = [];
const NO_SUPPLEMENTS: Supplement[] = [];

/** Wraps the app and provides the shared data. */
export function AppDataProvider({ children }: { children: ReactNode }) {
  // Wrapped in an object so we can tell "still loading" (undefined) from "no profile yet" ({ profile: undefined })
  const profileResult = useLiveQuery(async () => ({ profile: await db.profile.get("me") }), []);
  const customFoods = useLiveQuery(() => db.foods.toArray(), [], NO_FOODS);
  const customRecipes = useLiveQuery(() => db.recipes.toArray(), [], NO_RECIPES);
  const foodEdits = useLiveQuery(() => db.foodEdits.toArray(), [], NO_EDITS);
  const supplements = useLiveQuery(() => db.supplements.orderBy("updatedAt").toArray(), [], NO_SUPPLEMENTS);

  const profile = profileResult?.profile;
  const catalog = useMemo(() => buildCatalog(customFoods, customRecipes, foodEdits), [customFoods, customRecipes, foodEdits]);
  const targets = useMemo(() => (profile ? computeTargets(profileToBody(profile)) : undefined), [profile]);
  const microTargets = useMemo(() => (profile ? microTargetsForProfile(profile) : undefined), [profile]);

  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const showToast = useCallback((text: string, action?: { label: string; run: () => void }, ms = 5000) => {
    window.clearTimeout(timer.current);
    setToast({ id: Date.now(), text, actionLabel: action?.label, onAction: action?.run });
    timer.current = window.setTimeout(() => setToast(null), ms);
  }, []);

  const value = useMemo<AppDataValue>(
    () => ({ loading: profileResult === undefined, profile, targets, catalog, supplements, microTargets, showToast }),
    [profileResult, profile, targets, catalog, supplements, microTargets, showToast],
  );

  return (
    <AppDataContext.Provider value={value}>
      {children}
      {toast && (
        <div className="toast" role="status" key={toast.id}>
          <span className="grow">{toast.text}</span>
          {toast.actionLabel && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                setToast(null);
              }}
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </AppDataContext.Provider>
  );
}

/** Reads the shared data inside any screen. */
export function useAppData(): AppDataValue {
  const value = useContext(AppDataContext);
  if (!value) throw new Error("useAppData must be used inside <AppDataProvider>");
  return value;
}
