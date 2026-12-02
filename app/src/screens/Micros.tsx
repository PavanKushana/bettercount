/**
 * Micros.tsx - vitamins and minerals on the Today and Week screens.
 *
 *  - MicrosCard (Today): your supplements as tap-to-take chips (only if you added any in Me),
 *    then iron, calcium, B12 and vitamin D as small bars against your daily reference.
 *  - MicroWarnings (Today, under the limits line): upper-limit warnings, so they are seen straight away.
 *  - WeekMicros (Week): the average a day for the week.
 *
 * It sits BELOW the meals on purpose: the flower stays the main picture, these are the extra details.
 * The bars use a neutral colour, not the four nutrient colours (those belong to the meters on top).
 */
import { setSupplementTaken } from "../db";
import {
  fmtMicro,
  fmtMicroNumber,
  MICRO_INFO,
  MICRO_KEYS,
  type DayMicros,
  type MicroKey,
  type MicroTargets,
  type MicroWarning,
} from "../lib/micros";
import type { Micros, SupplementLog } from "../lib/types";
import { useAppData } from "../state/AppData";
import { AlertIcon, CheckIcon } from "../components/Icons";

/** One bar: "Iron  8.2 of 11 mg", with words for "reached" and "over the limit" (never colour alone). */
function MicroRow({ k, value, fromSupplements, targets, prefix }: { k: MicroKey; value: number; fromSupplements: number; targets: MicroTargets; prefix?: string }) {
  const { reference, max } = targets[k];
  const over = max !== null && value > max;
  const reached = value >= reference;
  const share = Math.min(1, reference > 0 ? value / reference : 0);
  const status = over ? "over the limit" : reached ? "reached" : null;
  return (
    <li className={`micro-row${over ? " over" : ""}`}>
      <div className="micro-head">
        <span className="micro-name">{MICRO_INFO[k].label}</span>
        <span className="micro-value">
          {prefix}
          <b>{fmtMicroNumber(value)}</b> of {fmtMicro(reference, k)}
          {status && <span className={`micro-status${over ? " over" : ""}`}> · {status}</span>}
        </span>
      </div>
      <div
        className="micro-bar"
        role="meter"
        aria-label={MICRO_INFO[k].label}
        aria-valuemin={0}
        aria-valuemax={reference}
        aria-valuenow={Math.round(value * 100) / 100}
        aria-valuetext={`${fmtMicro(value, k)} of ${fmtMicro(reference, k)}${status ? `, ${status}` : ""}`}
      >
        <span style={{ width: `${share * 100}%` }} />
      </div>
      {fromSupplements > 0 && <div className="micro-sub">{fmtMicro(fromSupplements, k)} of it from supplements</div>}
    </li>
  );
}

/** The plain-words explanation under the bars (folded away until you open it). */
function MicroExplainer() {
  return (
    <details className="small ink-2">
      <summary className="small">What these numbers mean</summary>
      <div className="stack-sm" style={{ marginTop: 6 }}>
        <p>
          The second number is the amount the German Nutrition Society (DGE) recommends a day for adults. It is a
          long-term average: a low day is fine if the week is good.
        </p>
        <p>
          <b>Vitamin D</b> is different. From about April to September, sun on your skin makes most of it. Food only gives
          about 2 to 4 µg a day (DGE), so a short bar here is normal. The 20 µg is the amount for when your skin makes
          none (winter, or little time outside).
        </p>
        <p>
          <b>Vitamin B12</b> is almost only in animal food (milk, curd, eggs, fish, meat). If you eat little of it, a B12
          supplement is the usual advice (DGE).
        </p>
        <p>
          <b>Upper limits</b> (EFSA): calcium 2,500 mg, vitamin D 100 µg, iron 40 mg (a "safe level"). Food alone
          rarely gets there; high-dose supplements can. B12 has no upper limit.
        </p>
        <p>Not medical advice. If a doctor gave you a dose, follow the doctor.</p>
      </div>
    </details>
  );
}

/** Upper-limit warnings for the day, shown under the limits line on Today. */
export function MicroWarnings({ warnings }: { warnings: MicroWarning[] }) {
  if (warnings.length === 0) return null;
  return (
    <div className="note block" role="status">
      <AlertIcon size={18} />
      <span>
        {warnings.map((w) => (
          <span key={w.key} style={{ display: "block" }}>
            {w.text}
          </span>
        ))}
      </span>
    </div>
  );
}

interface MicrosCardProps {
  day: string;
  micros: DayMicros;
  logs: SupplementLog[];
  missingCount: number; // logged items with no vitamin numbers
}

/** The Today card: supplement chips (if any) and the four bars. */
export function MicrosCard({ day, micros, logs, missingCount }: MicrosCardProps) {
  const { supplements, microTargets } = useAppData();
  if (!microTargets) return null;
  const takenIds = new Set(logs.map((l) => l.supplementId));
  // A supplement you deleted still shows on the days you took it (from its snapshot), but can not be tapped
  const deletedTaken = logs.filter((l) => !supplements.some((s) => s.id === l.supplementId));

  return (
    <section className="card stack-sm" aria-labelledby="micros-title">
      <div className="spread">
        <h2 className="h3" id="micros-title">
          Vitamins and minerals
        </h2>
        <span className="small muted">{supplements.length > 0 || logs.length > 0 ? "food + supplements" : "from food"}</span>
      </div>

      {(supplements.length > 0 || deletedTaken.length > 0) && (
        <div className="stack-sm">
          <p className="small ink-2">Tap what you took today:</p>
          <div className="chips" role="group" aria-label="Supplements taken">
            {supplements.map((s) => {
              const taken = takenIds.has(s.id);
              return (
                <button
                  type="button"
                  key={s.id}
                  className="chip"
                  aria-pressed={taken}
                  onClick={() => void setSupplementTaken(day, s, !taken)}
                >
                  {taken && <CheckIcon size={16} />} {s.name}
                  <span className="chip-sub"> · {s.usualDoses === 1 ? s.doseLabel : `${s.usualDoses} x ${s.doseLabel}`}</span>
                </button>
              );
            })}
            {deletedTaken.map((l) => (
              <span key={l.id} className="chip taken">
                <CheckIcon size={16} /> {l.name} (deleted)
              </span>
            ))}
          </div>
        </div>
      )}

      <ul className="micro-list">
        {MICRO_KEYS.map((k) => (
          <MicroRow key={k} k={k} value={micros.total[k]} fromSupplements={micros.supplements[k]} targets={microTargets} />
        ))}
      </ul>

      {missingCount > 0 && (
        <p className="small muted">
          About: {missingCount} item{missingCount === 1 ? " has" : "s have"} no vitamin numbers (logged before vitamins were added, or
          your own foods without them), so the totals can be a little low.
        </p>
      )}
      <MicroExplainer />
    </section>
  );
}

/** The Week card: average a day over the days you logged, and how many days went over a limit. */
export function WeekMicros({ dayTotals, daysOverLimit }: { dayTotals: { total: Micros; supplements: Micros }[]; daysOverLimit: number }) {
  const { microTargets } = useAppData();
  if (!microTargets || dayTotals.length === 0) return null;
  const n = dayTotals.length;
  const avg = (pick: (d: { total: Micros; supplements: Micros }) => number) => dayTotals.reduce((s, d) => s + pick(d), 0) / n;
  return (
    <section className="card stack-sm" aria-labelledby="week-micros-title">
      <div>
        <h2 className="h3" id="week-micros-title">
          Vitamins and minerals
        </h2>
        <p className="small muted">
          Average a day, over {n} logged day{n === 1 ? "" : "s"}. Food and supplements together.
        </p>
      </div>
      <ul className="micro-list">
        {MICRO_KEYS.map((k) => (
          <MicroRow key={k} k={k} value={avg((d) => d.total[k])} fromSupplements={avg((d) => d.supplements[k])} targets={microTargets} prefix="avg " />
        ))}
      </ul>
      {daysOverLimit > 0 && (
        <div className="note block" role="status">
          <AlertIcon size={18} />
          <span>
            {daysOverLimit} day{daysOverLimit === 1 ? "" : "s"} this week went over an upper limit. Open the day to see which one.
          </span>
        </div>
      )}
    </section>
  );
}
