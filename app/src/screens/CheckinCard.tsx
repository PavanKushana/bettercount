/**
 * CheckinCard.tsx - the weekly check-in on the Week tab: your real burn from your own log and weights,
 * and the offer to use it for your plan. Nothing changes until you tap it, and you can go back to the formula.
 */
import { useLiveQuery } from "dexie-react-hooks";
import { entriesBetween, updateProfile, weightsBetween } from "../db";
import { checkin, CHECKIN, worthChanging } from "../lib/checkin";
import { addDays, formatDay, todayKey } from "../lib/dates";
import { fmtInt } from "../lib/format";
import { computeTargets } from "../lib/targets";
import { formatWeightChange } from "../lib/units";
import { profileToBody, unitsOf, useAppData } from "../state/AppData";

export function CheckinCard() {
  const { profile, targets, showToast } = useAppData();
  const today = todayKey();
  const from = addDays(today, -CHECKIN.days);
  const data = useLiveQuery(async () => ({ entries: await entriesBetween(from, today), weights: await weightsBetween(from, today) }), [from, today]);
  if (!profile || !targets || !data) return null;

  const perDay = new Map<string, number>();
  for (const e of data.entries) perDay.set(e.date, (perDay.get(e.date) ?? 0) + e.nutrients.kcal);
  const body = profileToBody(profile);
  const formula = computeTargets({ ...body, measuredBurn: null }).tdee;
  const r = checkin([...perDay].map(([date, kcal]) => ({ date, kcal })), data.weights, today, formula);
  const used = profile.measuredBurn;
  const unit = unitsOf(profile).weightUnit;
  // compare with what the plan uses now, not only with the formula
  const diff = r.kind === "result" ? r.burn - Math.round(targets.tdee / 10) * 10 : 0;
  const offer = r.kind === "result" && (used ? Math.abs(diff) >= CHECKIN.minChange : worthChanging(r));
  const preview = offer && r.kind === "result" ? computeTargets({ ...body, measuredBurn: r.burn }).kcal : null;

  /** Uses a number for the plan (or the formula again), with Undo. */
  async function use(measuredBurn: typeof used) {
    const before = profile!.measuredBurn;
    await updateProfile({ measuredBurn });
    showToast(measuredBurn ? "Your plan now uses your own number." : "Your plan uses the formula again.", {
      label: "Undo",
      run: () => void updateProfile({ measuredBurn: before }),
    });
  }

  return (
    <section className="card stack-sm" aria-labelledby="checkin-title">
      <h2 className="h3" id="checkin-title">Check-in: your real number</h2>
      {r.kind === "waiting" && (
        <>
          <p className="ink-2">
            Formulas only guess. After about two weeks of food and weights, the app works out what your body really uses.
          </p>
          <div className="checkin-progress">
            <Progress label="days with food" have={r.loggedDays} need={r.needDays} />
            <Progress label="weigh-ins" have={r.weighIns} need={r.needWeighIns} />
          </div>
          <p className="small muted">Counts the last {CHECKIN.days} days, without today. A day under {CHECKIN.minDayKcal} kcal counts as not complete. Some gaps are fine, big ones are not. Weigh-ins need to spread over at least 10 days.</p>
        </>
      )}
      {r.kind === "gaps" && (
        <p>
          Your log and your weight do not fit together (it would mean {fmtInt(r.burn)} kcal a day). Most likely some food is missing in the
          log. The plan stays as it is.
        </p>
      )}
      {r.kind === "result" && (
        <>
          <p>
            You ate about <b>{fmtInt(r.intake)} kcal</b> a day and your weight {Math.abs(r.perWeek) < 0.05 ? "stayed the same" : `went ${r.perWeek < 0 ? "down" : "up"} about ${formatWeightChange(Math.abs(Math.round(r.perWeek * 100) / 100), unit)} a week`}. So your body uses about{" "}
            <b>{fmtInt(r.burn)} kcal</b> a day. The formula says {fmtInt(r.formula)}.
          </p>
          {offer && preview !== null ? (
            <button type="button" className="btn btn-primary btn-block" onClick={() => void use({ kcal: r.burn, date: today })}>
              Use it: {fmtInt(preview)} kcal a day
            </button>
          ) : (
            <p className="small ink-2">That fits your plan. Nothing to change.</p>
          )}
        </>
      )}
      {used && (
        <p className="small">
          Your plan uses {fmtInt(used.kcal)} kcal from the check-in on {formatDay(used.date)}.{" "}
          <button type="button" className="link-btn" onClick={() => void use(undefined)}>
            Use the formula again
          </button>
        </p>
      )}
    </section>
  );
}

/** "9 of 14 days with food", with a bar. */
function Progress({ label, have, need }: { label: string; have: number; need: number }) {
  return (
    <div>
      <p className="small">
        <b className="num">{have}</b> of {need} {label}
      </p>
      <div className="micro-bar" aria-hidden="true">
        <span style={{ width: `${Math.min(have / need, 1) * 100}%` }} />
      </div>
    </div>
  );
}
