/**
 * slices.ts - the coloured slices on a figure. Every slice knows its place; when that changes, it flies there.
 * Slices over 100 % stack up on the head like a hat.
 */
import { add, clamp, curve, lerp, mix3, norm, NO_TURN, quatAxis, quatMix, quatMul, quatTurn, smooth, sub, type Quat, type Vec3 } from "./maths";
import type { Figure } from "./figure";
import { FILL, HEAD_TOP, SLICES } from "./skeleton";

/** What a slice stands for. */
export interface SliceItem {
  key: string;
  kind: number;
  food: string;
  planned?: boolean; // not eaten yet: an outline
}

interface Flight {
  from: Vec3;
  t: number; // seconds; negative = still waiting for its turn
  dur: number;
  small: number; // its size at the start
  bend: number;
  spins: 1 | -1;
}

interface Slice extends SliceItem {
  n: number; // its place in the day: 0 = a foot, 99 = the last one, more = hat
  fly: Flight | null;
  p: Vec3;
  q: Quat;
  grow: number;
}

interface Leaving {
  kind: number;
  from: Vec3;
  goal: Vec3;
  t: number;
  p: Vec3;
  q: Quat;
  grow: number;
}

export const HAT = 26; // the most slices a hat can have
const LEAVE_SECONDS = 0.6;

export interface SetOptions {
  from?: (item: SliceItem) => Vec3; // where a new slice comes from
  to?: (item: SliceItem) => Vec3; // where an old one goes
  still?: boolean; // everything in place at once
}

export class Slices {
  items = new Map<string, Slice>();
  leaving: Leaving[] = [];
  /** cover[n] is true when a coloured slice sits on place n. */
  cover: boolean[] = Array.from({ length: SLICES }, () => false);

  constructor(private fig: Figure) {}

  /** Place number n of the day: where it is right now, how it is turned and how big it is. part = -1 on the hat. */
  spot(n: number): { p: Vec3; q: Quat; rx: number; rz: number; part: number } {
    if (n < SLICES) {
      const part = FILL[n];
      return { p: this.fig.parts[part].p, q: this.fig.parts[part].q, rx: this.fig.shape.rx[part], rz: this.fig.shape.rz[part], part };
    }
    const top = this.fig.parts[HEAD_TOP];
    const up = n - SLICES + 1;
    const r = 0.05 - Math.min(up, 14) * 0.0021;
    return { p: add(top.p, quatTurn(top.q, [0, 0.0205 * up, 0])), q: top.q, rx: r, rz: r, part: -1 };
  }

  /** Where a slice is right now. */
  private now(s: Slice): Vec3 {
    return [...(s.fly ? s.p : this.spot(s.n).p)];
  }

  /** The new list of slices, first eaten first. New ones fly in, old ones fly off, the others fly to their new place. */
  set(list: readonly SliceItem[], { from, to, still }: SetOptions = {}): void {
    const keep = new Set<string>();
    const fresh = list.filter((it) => !this.items.has(it.key)).length;
    const gap = clamp(0.55 / Math.max(1, fresh), 0.012, 0.055); // few come one after the other, many in a stream
    let order = 0;
    list.slice(0, SLICES + HAT).forEach((it, n) => {
      keep.add(it.key);
      const s = this.items.get(it.key);
      if (!s) {
        const start = from ? from(it) : add(this.spot(n).p, [0, 0.5, 0]);
        const fly: Flight = { from: start, t: -order++ * gap, dur: 0.62 + Math.random() * 0.12, small: 0.35, bend: (Math.random() - 0.5) * 0.3, spins: Math.random() < 0.5 ? -1 : 1 };
        this.items.set(it.key, { ...it, n, fly: still ? null : fly, p: start, q: NO_TURN, grow: 0 });
        return;
      }
      if (s.n !== n) {
        const fly: Flight = { from: this.now(s), t: -Math.abs(s.n - n) * 0.002 - order++ * 0.003, dur: 0.75, small: 1, bend: (Math.random() - 0.5) * 0.5, spins: n > s.n ? 1 : -1 };
        s.fly = still ? null : fly;
        s.n = n;
      }
      s.kind = it.kind;
      s.food = it.food;
      s.planned = it.planned; // ticked "Ate it": the outline fills in place
    });
    let gone = 0;
    for (const [key, s] of this.items) {
      if (keep.has(key)) continue;
      this.items.delete(key);
      if (still) continue;
      const start = this.now(s);
      this.leaving.push({ kind: s.kind, from: start, goal: to ? to(s) : add(start, [0, 0.4, 0]), t: -gone++ * 0.006, p: start, q: NO_TURN, grow: 1 });
    }
    if (still) this.leaving = [];
    this.cover.fill(false);
    for (const s of this.items.values()) if (!s.fly && s.n < SLICES) this.cover[s.n] = true;
  }

  /** Moves everything that flies. `onLand` is called for every slice that arrives. */
  step(dt: number, onLand: () => void): void {
    for (const s of this.items.values()) {
      const f = s.fly;
      if (!f) continue;
      f.t += dt;
      const k = clamp(f.t / f.dur, 0, 1);
      const goal = this.spot(s.n);
      const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
      const out = norm([(f.from[0] + goal.p[0]) / 2 + 0.0001, 0, (f.from[2] + goal.p[2]) / 2 + 0.25]);
      const middle = add(mix3(f.from, goal.p, 0.5), [out[0] * 0.2 + f.bend, 0.16, out[2] * 0.2]);
      s.p = curve(f.from, middle, goal.p, e);
      s.q = quatMul(quatMix(NO_TURN, goal.q, e), quatAxis([1, 0, 0], (1 - e) * 5 * f.spins));
      s.grow = lerp(f.small, 1, smooth(k * 1.4));
      if (k < 1) continue;
      s.fly = null;
      if (s.n < SLICES) this.cover[s.n] = true;
      if (goal.part >= 0) {
        // the body feels it
        const part = this.fig.parts[goal.part];
        const dir = norm(sub(goal.p, middle));
        part.glow = 0.85;
        part.bulgeSpeed += 2.6;
        for (let d = 0; d < 3; d++) part.v[d] += dir[d] * 0.16;
      }
      onLand();
    }
    for (const s of this.leaving) {
      s.t += dt;
      const e = clamp(s.t / LEAVE_SECONDS, 0, 1) ** 2;
      s.p = curve(s.from, add(mix3(s.from, s.goal, 0.5), [0, 0.12, 0.2]), s.goal, e);
      s.q = quatAxis([1, 0, 0], e * 5);
      s.grow = 1 - e * 0.8;
    }
    this.leaving = this.leaving.filter((s) => s.t < LEAVE_SECONDS);
  }

  /** Ends all flights at once (reduced motion). */
  finish(): void {
    for (const s of this.items.values()) {
      s.fly = null;
      if (s.n < SLICES) this.cover[s.n] = true;
    }
    this.leaving = [];
  }

  /** The slice on a part of the body, if there is one. */
  onPlace(n: number): SliceItem | null {
    for (const s of this.items.values()) if (s.n === n) return s;
    return null;
  }

  get busy(): boolean {
    if (this.leaving.length) return true;
    for (const s of this.items.values()) if (s.fly) return true;
    return false;
  }
}
