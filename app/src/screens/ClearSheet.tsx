/**
 * ClearSheet.tsx - clear what you logged in one go: one meal, the whole day, or every day.
 * This pop-up is the one question; after that the toast offers Undo.
 * Your profile, weights, waist, favourites, own foods and dishes are never touched.
 */
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { clearLogs, db, restoreLogs, type ClearScope } from "../db";
import { formatDay, todayKey } from "../lib/dates";
import { fmtInt } from "../lib/format";
import type { LogEntry, Meal } from "../lib/types";
import { fmtWater } from "../lib/water";
import { useAppData } from "../state/AppData";
import { TrashIcon } from "../components/Icons";
import { RadioCards, Sheet } from "../components/ui";
import { MEALS, mealLabel } from "./LogSheets";

const UNDO_MS = 10_000; // the Undo message stays longer here, because more is gone

type Choice = Meal | "day" | "all";

interface ClearSheetProps {
  day: string;
  entries: LogEntry[];
  waterMl: number;
  supplementCount: number;
  onClose: () => void;
  /** Plays the "sweep away" animation for the rows that are about to go. */
  beforeClear: (meal: Meal | null) => Promise<void>;
}

/** "3 items", "1 item". */
const count = (n: number, word: string) => `${fmtInt(n)} ${word}${n === 1 ? "" : "s"}`;

export function ClearSheet({ day, entries, waterMl, supplementCount, onClose, beforeClear }: ClearSheetProps) {
  const { showToast } = useAppData();
  const dayHasLogs = entries.length > 0 || waterMl > 0 || supplementCount > 0;
  const [choice, setChoice] = useState<Choice>(dayHasLogs ? "day" : "all");
  const allDays = useLiveQuery(async () => {
    const list = await db.entries.toArray();
    const days = new Set([...list.map((e) => e.date), ...(await db.water.toCollection().primaryKeys())]);
    for (const l of await db.supplementLogs.toArray()) days.add(l.date);
    return { items: list.length, days: days.size };
  }, []);

  const isToday = day === todayKey();
  const dayParts = [
    entries.length > 0 && count(entries.length, "item"),
    waterMl > 0 && `${fmtWater(waterMl)} of drinks`,
    supplementCount > 0 && count(supplementCount, "supplement"),
  ].filter(Boolean);

  const options: { value: Choice; label: string; hint: string }[] = [
    ...MEALS.map(({ value, label }) => ({ value, label, n: entries.filter((e) => e.meal === value).length }))
      .filter((m) => m.n > 0)
      .map((m) => ({ value: m.value as Choice, label: `Only ${m.label.toLowerCase()}`, hint: count(m.n, "item") })),
    ...(dayHasLogs ? [{ value: "day" as Choice, label: isToday ? "All of today" : `All of ${formatDay(day)}`, hint: dayParts.join(", ") }] : []),
    {
      value: "all",
      label: "Every day",
      hint: allDays ? `${count(allDays.items, "item")} on ${count(allDays.days, "day")}, with drinks and supplement ticks` : "Counting...",
    },
  ];

  const button =
    choice === "all" ? "Clear every day" : choice === "day" ? (isToday ? "Clear today" : "Clear this day") : `Clear ${mealLabel(choice).toLowerCase()}`;

  /** Clears the choice (the rows sweep away first) and offers Undo. */
  async function clear() {
    const meal = choice === "day" || choice === "all" ? null : choice;
    const scope: ClearScope = choice === "all" ? { kind: "all" } : meal ? { kind: "meal", date: day, meal } : { kind: "day", date: day };
    onClose();
    await beforeClear(meal);
    const cleared = await clearLogs(scope);
    const what = meal ? mealLabel(meal) : choice === "all" ? "Every day" : isToday ? "Today" : formatDay(day);
    showToast(`${what} cleared`, { label: "Undo", run: () => void restoreLogs(cleared) }, UNDO_MS);
  }

  return (
    <Sheet
      title="Clear"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger grow" onClick={() => void clear()}>
            <TrashIcon size={20} /> {button}
          </button>
        </>
      }
    >
      <RadioCards label="What do you want to clear?" value={choice} options={options} onChange={setChoice} />
      <p className="small muted">
        Your profile, weight, waist, favourites and own foods stay. Undo is there for 10 seconds
        {choice === "all" ? ", so export a backup in Me first if you may want these days back." : "."}
      </p>
    </Sheet>
  );
}
