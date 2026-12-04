/**
 * figure.test.ts - checks the body made of 100 slices: its skeleton, its springs, the flying slices, the light of the
 * day and the small maths behind them. All of it runs without a screen.
 * Run with: npm test
 */
import { describe, expect, it } from "vitest";
import { Camera } from "./camera";
import { Figure } from "./figure";
import { clockText, DAY_FROM, DAY_TO, dayPart, eatenHour, groundAt, homeHour, MEAL_HOUR, mixHex, NIGHT } from "./light";
import { curve, ease, len, norm, quatFromUp, quatMul, quatTurn, quatY, smooth, sub, wrapAngle, type Vec3 } from "./maths";
import { armPose, bodyShape, buildOf, EYE_SLOT, FILL, FILL_OF, flatFigure, handPlace, HEAD_TOP, SLICES, SLOTS, THUMB_SLOTS, WAIST_SLOT } from "./skeleton";
import { HAT, Slices, type SliceItem } from "./slices";

/** Lets a figure live for some seconds. */
function live(f: Figure, seconds: number): void {
  for (let i = 0; i < seconds * 120; i++) f.step(1 / 120);
}
const items = (n: number): SliceItem[] => Array.from({ length: n }, (_, i) => ({ key: `k${i}`, kind: i % 4, food: "f" }));

describe("maths", () => {
  it("turns directions", () => {
    const x = quatTurn(quatY(Math.PI / 2), [0, 0, 1]);
    expect(x[0]).toBeCloseTo(1);
    const tipped = quatTurn(quatFromUp([1, 1, 0]), [0, 1, 0]);
    expect(tipped[0]).toBeCloseTo(Math.SQRT1_2);
    expect(len(quatTurn(quatMul(quatY(0.7), quatFromUp([0.3, -1, 0.2])), [0.2, 0.5, 0.1]))).toBeCloseTo(len([0.2, 0.5, 0.1]));
    expect(quatTurn(quatFromUp([0, -1, 0]), [0, 1, 0])[1]).toBeCloseTo(-1); // straight down is no exception
  });

  it("takes the short way round, and eases the same at any speed of the screen", () => {
    expect(wrapAngle(Math.PI * 2 + 0.2)).toBeCloseTo(0.2);
    expect(wrapAngle(-Math.PI * 1.9)).toBeCloseTo(Math.PI * 0.1);
    let a = 0;
    for (let i = 0; i < 10; i++) a = ease(a, 1, 5, 0.01);
    expect(a).toBeCloseTo(ease(0, 1, 5, 0.1));
    expect(smooth(-1)).toBe(0);
    expect(smooth(0.5)).toBeCloseTo(0.5);
    expect(norm([0, 0, 0])).toEqual([0, 0, 0]);
  });

  it("a curve starts and ends where it should", () => {
    const [a, b]: Vec3[] = [[0, 0, 0], [1, 2, 0]];
    expect(curve(a, [5, 5, 5], b, 0)).toEqual(a);
    expect(curve(a, [5, 5, 5], b, 1)).toEqual(b);
  });

  it("the camera finds a place on the screen and back again", () => {
    const c = new Camera();
    c.width = 390;
    c.height = 470;
    c.frame({ x0: -0.46, x1: 0.46, y0: -0.1, y1: 1.2, up: 0.085, deep: 0.06 }, { top: 74, right: 0, bottom: 4, left: 0 }, 0);
    const place: Vec3 = [0.12, 0.7, 0];
    const [x, y] = c.project(place);
    expect(x).toBeGreaterThan(195); // right of the middle
    const back = c.unproject(x, y, 0);
    expect(len(sub(back, place))).toBeLessThan(1e-4); // the matrices have single precision
    // the whole box fits: the feet and the hoops are on the stage
    expect(c.project([0, -0.05, 0])[1]).toBeLessThan(470);
    expect(c.project([0, 1.18, 0])[1]).toBeGreaterThan(60);
  });
});

describe("the shapes: female, male and the one in between", () => {
  const female = bodyShape(-1);
  const male = bodyShape(1);
  const neutral = bodyShape(0);
  const torsoAt = (y: number) => SLOTS.findIndex((s) => s.limb === "torso" && Math.abs(s.y - y) < 0.0125);
  const [hips, waist, chest] = [torsoAt(0.5143), torsoAt(0.6135), torsoAt(0.7623)];

  it("in between is the shape every slot was built with", () => {
    expect(neutral.rx).toEqual(SLOTS.map((s) => s.rx));
    expect(neutral.fwd).toEqual(SLOTS.map((s) => s.fwd));
  });

  it("female: wider hips, a narrower waist, narrower shoulders; male: a broader chest and shoulders, narrower hips", () => {
    expect(female.rx[hips]).toBeGreaterThan(male.rx[hips]);
    expect(female.rx[waist]).toBeLessThan(male.rx[waist]);
    expect(male.rx[chest]).toBeGreaterThan(female.rx[chest]);
    expect(male.shoulderX).toBeGreaterThan(female.shoulderX);
    expect(female.hipX).toBeGreaterThan(male.hipX);
  });

  it("changes smoothly: half way is half of each, and both sides stay the same", () => {
    const half = bodyShape(-0.5);
    expect(half.rx[hips]).toBeCloseTo((neutral.rx[hips] + female.rx[hips]) / 2, 6);
    for (const shape of [female, male]) {
      SLOTS.forEach((s, i) => {
        if (s.side !== 1) return;
        const twin = SLOTS.findIndex((t) => t.side === -1 && t.limb === s.limb && t.y === s.y);
        expect(shape.rx[i]).toBe(shape.rx[twin]);
      });
      for (const v of shape.rx) expect(v).toBeGreaterThan(0.008);
    }
    expect(buildOf("female")).toBe(-1);
    expect(buildOf("male")).toBe(1);
    expect(buildOf(null)).toBe(0);
  });

  it("the figure moves to its new shape by itself, and never because of food or weight", () => {
    const fig = new Figure();
    fig.buildGoal = 1;
    for (let i = 0; i < 200; i++) fig.step(0.01);
    expect(fig.build).toBe(1);
    expect(fig.shape.shoulderX).toBe(male.shoulderX);
  });
});

describe("the hands are mittens", () => {
  it("end round, not in a point, and each has a thumb slot on the hand", () => {
    const hand = SLOTS.filter((s) => s.limb === "arm" && s.side === 1 && s.y > 0.8);
    const tip = hand[hand.length - 1];
    const palm = Math.max(...hand.map((s) => s.rz));
    expect(tip.rz).toBeGreaterThan(palm * 0.7); // a mitten, not a cone
    expect(THUMB_SLOTS).toHaveLength(2);
    for (const slot of THUMB_SLOTS) expect(SLOTS[slot].limb).toBe("arm");
    expect(SLOTS[THUMB_SLOTS[0]].side).toBe(-1);
  });
});

describe("the skeleton", () => {
  it("has exactly 100 places, the same on both sides", () => {
    expect(SLOTS).toHaveLength(SLICES);
    const left = SLOTS.filter((s) => s.side === -1);
    const right = SLOTS.filter((s) => s.side === 1);
    expect(left).toHaveLength(39);
    expect(right.map((s) => [s.limb, s.y, s.rx, s.rz])).toEqual(left.map((s) => [s.limb, s.y, s.rx, s.rz]));
    for (const s of SLOTS) expect(Math.min(s.rx, s.rz)).toBeGreaterThan(0.008); // nothing too thin to see
  });

  it("fills every place once: feet first, hands and the top of the head last", () => {
    expect([...FILL].sort((a, b) => a - b)).toEqual(SLOTS.map((_s, i) => i));
    FILL.forEach((slot, n) => expect(FILL_OF[slot]).toBe(n));
    expect(SLOTS[FILL[0]].limb).toBe("leg");
    expect(SLOTS.slice(0, 42).every((_s, i) => FILL_OF[i] < 43)).toBe(true); // both legs before the body
    expect(FILL_OF[HEAD_TOP]).toBeGreaterThan(92);
    const hands = SLOTS.map((s, i) => ({ s, i })).filter(({ s }) => s.limb === "arm" && s.y > 0.95);
    for (const { i } of hands) expect(FILL_OF[i]).toBeGreaterThan(92);
  });

  it("knows its landmarks", () => {
    expect(SLOTS[EYE_SLOT].rx).toBe(Math.max(...SLOTS.filter((s) => s.limb === "head").map((s) => s.rx)));
    expect(SLOTS[WAIST_SLOT].limb).toBe("torso");
    const torso = SLOTS.filter((s) => s.limb === "torso" && s.y > 0.55 && s.y < 0.75);
    expect(SLOTS[WAIST_SLOT].rx).toBeCloseTo(Math.min(...torso.map((s) => s.rx)), 2); // the narrowest place
  });

  it("the arm rises with every step towards its goal, and ends above the head", () => {
    let before = -1;
    for (let p = 0; p <= 1.0001; p += 0.05) {
      const y = handPlace(1, p)[1];
      expect(y).toBeGreaterThan(before);
      before = y;
    }
    expect(handPlace(1, 0)[1]).toBeLessThan(0.5);
    expect(handPlace(1, 1)[1]).toBeGreaterThan(1.02);
    expect(handPlace(-1, 0.6)[0]).toBeCloseTo(-handPlace(1, 0.6)[0]);
    expect(armPose(7)).toEqual(armPose(1.05)); // more than reached does not break the arm
  });

  it("the flat figure has all slices and the same arms", () => {
    const flat = flatFigure(0, 1);
    expect(flat).toHaveLength(SLICES);
    const tips = flat.filter((f) => SLOTS[f.slot].limb === "arm" && SLOTS[f.slot].last);
    expect(tips[0].y).toBeLessThan(0.45); // left hangs
    expect(tips[1].y).toBeGreaterThan(1.05); // right is up
  });
});

describe("the living figure", () => {
  it("stands on the floor and is 1 tall", () => {
    const f = new Figure();
    f.settle();
    const heights = f.parts.map((p) => p.p[1]);
    expect(Math.min(...heights)).toBeGreaterThan(0);
    expect(Math.min(...heights)).toBeLessThan(0.03);
    expect(Math.max(...heights)).toBeGreaterThan(0.96);
    expect(Math.max(...heights)).toBeLessThan(1.02);
  });

  it("lifts an arm to its goal and comes to rest", () => {
    const f = new Figure();
    f.still = true; // no breathing
    f.settle();
    f.right.goal = 1;
    live(f, 4);
    expect(f.right.at).toBeCloseTo(1, 2);
    expect(f.left.at).toBeCloseTo(0, 2);
    for (const p of f.parts) {
      expect(len(sub(p.p, p.home))).toBeLessThan(0.002);
      expect(p.p.every(Number.isFinite)).toBe(true);
    }
  });

  it("a push runs through the body and fades", () => {
    const f = new Figure();
    f.still = true;
    f.settle();
    f.poke(f.parts[WAIST_SLOT].p, [0, 0, -1], 1.2);
    live(f, 0.06);
    const moved = f.parts.map((p) => len(sub(p.p, p.home)));
    expect(moved[WAIST_SLOT]).toBeGreaterThan(0.01);
    expect(moved[0]).toBeLessThan(0.002); // the foot feels nothing yet
    live(f, 3);
    expect(Math.max(...f.parts.map((p) => len(sub(p.p, p.home))))).toBeLessThan(0.002);
  });

  it("jumps, and lands again", () => {
    const f = new Figure();
    f.settle();
    f.jump(1);
    let top = 0;
    for (let i = 0; i < 60; i++) {
      f.step(1 / 120);
      top = Math.max(top, f.parts[0].p[1]);
    }
    expect(top).toBeGreaterThan(0.08);
    live(f, 2);
    expect(f.parts[0].p[1]).toBeLessThan(0.05);
    expect(f.jumpHigh).toBe(0);
  });

  it("twists when it is spun: the head follows later than the feet", () => {
    const f = new Figure();
    f.settle();
    f.yaw = 1;
    f.step(1 / 120);
    f.step(1 / 120);
    expect(f.turnAt(0)).toBeGreaterThan(f.turnAt(0.99));
    live(f, 6);
    expect(f.turnAt(0.99)).toBeCloseTo(1, 1);
  });

  it("a pulled hand stretches the arm, and springs back when it is let go", () => {
    const f = new Figure();
    f.settle();
    f.right.goal = 0.3;
    f.right.pull = [0.6, 0.2, 0.05];
    live(f, 1);
    const hand = f.parts[SLOTS.length - 1];
    expect(hand.p[0]).toBeGreaterThan(0.5);
    f.letGo(1);
    expect(f.right.pull).toBeNull();
    live(f, 4);
    expect(f.right.at).toBeCloseTo(0.3, 2);
  });

  it("lies in piles at first, all slices low on the plinth", () => {
    const f = new Figure();
    f.pile = 1;
    f.settle();
    expect(Math.max(...f.parts.map((p) => p.p[1]))).toBeLessThan(0.3);
  });

  it("gets taller, never wider", () => {
    const f = new Figure();
    f.still = true;
    f.settle();
    const wide = Math.max(...f.parts.map((p) => Math.abs(p.p[0])));
    f.tall = 1.1;
    f.settle();
    expect(Math.max(...f.parts.map((p) => p.p[1]))).toBeGreaterThan(1.07);
    expect(Math.max(...f.parts.map((p) => Math.abs(p.p[0])))).toBeCloseTo(wide);
  });
});

describe("flying slices", () => {
  /** A figure with its slices. */
  function make() {
    const fig = new Figure();
    fig.settle();
    return new Slices(fig);
  }
  const land = (s: Slices) => {
    for (let i = 0; i < 400; i++) s.step(1 / 60, () => undefined);
  };

  it("new ones fly in and cover their place when they arrive", () => {
    const s = make();
    s.set(items(20));
    expect(s.busy).toBe(true);
    expect(s.cover.filter(Boolean)).toHaveLength(0);
    let landed = 0;
    for (let i = 0; i < 400; i++) s.step(1 / 60, () => landed++);
    expect(landed).toBe(20);
    expect(s.busy).toBe(false);
    expect(s.cover.map((c, n) => (c ? n : -1)).filter((n) => n >= 0)).toEqual(Array.from({ length: 20 }, (_, n) => n));
    expect(s.onPlace(3)?.key).toBe("k3");
    expect(s.onPlace(20)).toBeNull();
  });

  it("keeps the ones that stay, and lets the others go", () => {
    const s = make();
    s.set(items(10));
    land(s);
    s.set(items(10).slice(4));
    expect(s.leaving).toHaveLength(4);
    expect(s.items.size).toBe(6);
    expect(s.items.get("k4")?.fly).not.toBeNull(); // moves down to the foot
    land(s);
    expect(s.leaving).toHaveLength(0);
    expect(s.onPlace(0)?.key).toBe("k4");
  });

  it("more than 100 become a hat, but not an endless one", () => {
    const s = make();
    s.set(items(300), { still: true });
    expect(s.items.size).toBe(100 + HAT);
    expect(s.cover.every(Boolean)).toBe(true);
    expect(s.spot(105).part).toBe(-1);
    expect(s.spot(110).p[1]).toBeGreaterThan(s.spot(101).p[1]);
  });

  it("with reduced motion everything is in its place at once", () => {
    const s = make();
    s.set(items(30), { still: true });
    expect(s.busy).toBe(false);
    s.set(items(12), { still: true });
    expect(s.busy).toBe(false);
    expect(s.cover.filter(Boolean)).toHaveLength(12);
  });
});

describe("the light of the day", () => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const luminance = (hex: string) => {
    const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };

  it("has a real colour at every hour, and never jumps", () => {
    let before = groundAt(0);
    for (let h = 0; h <= 24; h += 0.05) {
      const now = groundAt(h);
      expect(now).toMatch(/^#[0-9a-f]{6}$/);
      rgb(now).forEach((v, i) => expect(Math.abs(v - rgb(before)[i])).toBeLessThan(8));
      before = now;
    }
  });

  it("text is readable on it at every minute of the day, and at night", () => {
    for (let h = 0; h <= 24; h += 1 / 60) expect(contrast("#10281f", groundAt(h)), `at ${h}`).toBeGreaterThan(7);
    expect(contrast("#f3f1e2", NIGHT)).toBeGreaterThan(7);
  });

  it("knows the time", () => {
    expect(clockText(14.5)).toBe("14:30");
    expect(clockText(8)).toBe("8:00");
    expect(clockText(12.999)).toBe("13:00");
    expect(dayPart(DAY_FROM)).toBe(0);
    expect(dayPart(DAY_TO)).toBe(1);
    expect(dayPart(3)).toBe(0);
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
  });

  it("what is logged counts as eaten at the latest when the sun rests", () => {
    expect(homeHour(true, 10)).toBe(10);
    expect(homeHour(true, 2)).toBe(DAY_FROM);
    expect(homeHour(false, 10)).toBeGreaterThan(MEAL_HOUR.dinner); // a day that is over has everything
    expect(eatenHour("dinner", 10)).toBe(10); // logged early: still there now
    expect(eatenHour("breakfast", 20)).toBe(MEAL_HOUR.breakfast);
  });
});
