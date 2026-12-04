/**
 * world.ts - everything on the stage together: the figure with its slices, the seven figures of the week, the hoops, the
 * lamp that follows the sun, and the loop that draws. The screens tell it what to show (see Stage.tsx); it tells them
 * what people do (the handlers).
 */
import { Camera, type Box, type Inset } from "./camera";
import { Figure } from "./figure";
import { DAY_FROM, dayPart, groundAt, mixHex, NIGHT } from "./light";
import { add, clamp, ease, len, lerp, mat4Look, mat4Mul, mat4Ortho, mix3, mul, NO_TURN, norm, quatAxis, quatMul, quatTurn, quatY, smooth, sub, wrapAngle, type Quat, type Vec3 } from "./maths";
import { createPainter, LOOK, toLinear, type Light, type Painter, type Shape } from "./painter";
import { EYE_SLOT, FILL, FILL_OF, HALF, handPlace, SHOULDER, SIDES, SLICES, SLOTS, THUMB_SLOTS, WAIST_SLOT, type Side } from "./skeleton";
import { Slices } from "./slices";
import { attachTouch, type Touch } from "./touch";

export type SceneName = "none" | "hello" | "ask" | "height" | "today" | "week" | "body";

/** What the screens want to hear about. Slots are numbers of SLOTS, -1 = nothing. */
export interface Handlers {
  hover?(slot: number): void;
  tap?(slot: number): void;
  day?(index: number): void; // week: another day stands in front
  open?(index: number): void; // week: the day in front was tapped
  pull?(heights: number): void; // the head was pulled up by so many figure heights
  did?(what: "tap" | "spin" | "pull" | "jump"): void;
  frame?(dt: number): void;
}

/**
 * How the face looks. Gentle moods only: hungry (not sad) when something is low, sleepy (not sick) when it is too much.
 * A short line of text on the screen says the same in words.
 */
export type FaceMood = "plain" | "funny" | "hungry" | "happy" | "sleepy" | "calm";

/** One day of the week as a figure. */
export interface WeekDay {
  kinds: number[];
  left: number; // the arms: 0 hanging, 1 = goal reached
  right: number;
  face?: FaceMood;
}

/** What is lifted out of the crowd: one food or one nutrient. */
export type Focus = { food: string } | { kind: number };

/** How the figure feels on the result pages. */
export type Mood = "none" | "sleep" | "move";

const BOXES: Record<SceneName, Box> = {
  none: { x0: -0.46, x1: 0.46, y0: -0.1, y1: 1.2, up: 0.085, deep: 0.06 },
  hello: { x0: -0.46, x1: 0.46, y0: -0.12, y1: 1.2, up: 0.075, deep: 0.06 },
  ask: { x0: -0.5, x1: 0.5, y0: -0.12, y1: 1.1, up: 0.07, deep: 0.06 },
  height: { x0: -0.42, x1: 0.6, y0: -0.1, y1: 1.27, up: 0.05, deep: 0.06 },
  today: { x0: -0.46, x1: 0.46, y0: -0.1, y1: 1.2, up: 0.085, deep: 0.06 },
  week: { x0: -0.72, x1: 0.72, y0: -0.2, y1: 1.1, up: 0.19, deep: 0.6 },
  body: { x0: -0.46, x1: 0.6, y0: -0.1, y1: 1.2, up: 0.06, deep: 0.06 },
};
const RING = 0.55; // how far the seven figures stand from the middle
const STEP = (Math.PI * 2) / 7;
const LAST = 6; // the figure that stands in front when the carousel has not been turned

/** Sharper first, then less sharp when a phone can not keep up. */
const SHARPNESS = [2, 1.5, 1.1, 0.8];
const REST_S = 120; // after so long without a touch, a mouse move, scrolling or a change, the stage rests

/** The nutrient colours of tokens.css, a touch brighter where the light of the lamp takes some away. In the order of KINDS. */
const KIND_LIGHT = ["#a8165a", "#1f9b6c", "#1f6fd0", "#eaa41c", "#8d8a80"];
const KIND_DARK = ["#d8206f", "#26b780", "#2f86e6", "#d8931a", "#8fa39b"];

export class World {
  fig = new Figure();
  slices = new Slices(this.fig);
  week: Figure[] = Array.from({ length: 7 }, () => new Figure());
  weekDays: WeekDay[] = this.week.map(() => ({ kinds: [], left: 0, right: 0 }));
  camera = new Camera();
  scene: SceneName = "none";
  handlers: Handlers = {};
  inset: Inset = { top: 0, right: 0, bottom: 0, left: 0 };
  hour = DAY_FROM;
  dark = false;
  /** Reduced motion: everything stands still and changes at once. */
  still = false;
  hover = -1;
  mood: Mood = "none";
  /** Where the figure looks, from -1 to 1 [right, down]. null = at the finger, or around. */
  gaze: [number, number] | null = null;
  /** Is the tape around the waist? */
  tape = false;
  /** Height of the scan ring, or null. */
  scanAt: number | null = null;
  /** How the figure feels, for its face. Today sets it from the day; playing with it makes it funny for a moment. */
  face: FaceMood = "plain";
  /** The bathroom scale under the feet (the question about your weight): the kg it shows, or null = no scale. */
  scaleKg: number | null = null;
  carousel = 0;
  carouselSpeed = 0;
  picked = LAST;
  private front = LAST; // the day that stands in front when the week opens

  private painter: Painter | null;
  private touch: Touch;
  private focus: Focus | null = null;
  private focusPlaces = new Set<number>();
  private hoopDone = { left: false, right: false };
  private hoopSpin = 0;
  private plinth = { y: 0, speed: 0 };
  private waveAt = -99;
  private sipAt = -99; // when the last drink came, in seconds of performance.now()
  private sipWaiting = 0; // a drink while the stage was scrolled away: the sip comes when it is seen again (until this time)
  private playedAt = -99; // the last tap, spin, pull or jump, in seconds
  private funnyFrom = -99; // when the funny face began (it winks once at the start)
  private scaleOn = 0; // the scale grows out of the plinth: 0 = not there, 1 = there
  private sceneTime = 0;
  private nextMove = 0;
  private raf = 0;
  private last = 0;
  private awake = 0; // when something happened last
  private seen = true;
  private lost = false;
  private sharpness = 0;
  private slowFrames = 0;
  private light: Light = {
    lampSee: new Float32Array(16), lamp: [0, 1, 0], sky: [0.6, 0.6, 0.62], ground: [0.4, 0.36, 0.34], lampCol: [0.54, 0.5, 0.45],
    rim: [0.28, 0.25, 0.24], mark: [0.1, 0.1, 0.1], floorInk: [0, 0, 0], floorSize: 1.9, floorY: -0.046, floorShade: 0.34,
  };
  private colours = {
    plaster: [1, 1, 1] as Vec3, plinth: [1, 1, 1] as Vec3, sun: [1, 0.5, 0] as Vec3, eye: toLinear("#15130f"), eyeNight: toLinear("#f4f1e4"),
    water: toLinear("#2388c9"), kinds: KIND_LIGHT.map(toLinear),
  };
  private lightKey = "";
  private off: (() => void)[] = [];

  constructor(public canvas: HTMLCanvasElement) {
    this.painter = createPainter(canvas);
    this.touch = attachTouch(this, canvas);
    for (const f of this.week) f.simple = true;
    this.fig.settle();
    this.watch();
  }

  /** False when the browser has no WebGL 2: then a flat figure is shown instead. */
  get works(): boolean {
    return this.painter !== null;
  }

  /** Follows size, visibility and a lost graphics chip (phones take it away from pages in the background). */
  private watch(): void {
    const sizes = new ResizeObserver(() => this.resize());
    sizes.observe(this.canvas);
    const seen = new IntersectionObserver(([e]) => {
      this.seen = e.isIntersecting;
      if (!this.seen) return;
      if (this.sipWaiting > performance.now() / 1000) window.setTimeout(() => this.sip(), 350); // back from the drinks card
      this.sipWaiting = 0;
      this.wake();
    });
    seen.observe(this.canvas);
    const onVisible = () => !document.hidden && this.wake();
    document.addEventListener("visibilitychange", onVisible);
    const onScroll = () => this.wake(); // back from reading further down: it lives again
    window.addEventListener("scroll", onScroll, { passive: true });
    const onLost = (e: Event) => {
      e.preventDefault();
      this.lost = true;
    };
    const onBack = () => {
      this.painter = createPainter(this.canvas);
      this.lost = false;
      this.wake();
    };
    this.canvas.addEventListener("webglcontextlost", onLost);
    this.canvas.addEventListener("webglcontextrestored", onBack);
    this.off = [
      () => sizes.disconnect(),
      () => seen.disconnect(),
      () => document.removeEventListener("visibilitychange", onVisible),
      () => window.removeEventListener("scroll", onScroll),
      () => this.canvas.removeEventListener("webglcontextlost", onLost),
      () => this.canvas.removeEventListener("webglcontextrestored", onBack),
      () => this.touch.detach(),
    ];
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.raf = -1; // never again
    for (const off of this.off) off();
  }

  private resize(): void {
    const box = this.canvas.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return; // the stage is hidden
    const first = this.camera.width < 2;
    this.camera.width = box.width;
    this.camera.height = box.height;
    const ratio = Math.min(window.devicePixelRatio || 1, SHARPNESS[this.sharpness]);
    this.canvas.width = Math.round(box.width * ratio);
    this.canvas.height = Math.round(box.height * ratio);
    this.camera.frame(BOXES[this.scene], this.inset, first ? 0 : 1e-9); // later sizes: keep gliding
    this.wake();
  }

  // ---------- what the screens can do ----------

  setScene(scene: SceneName): void {
    if (scene === this.scene) return;
    this.scene = scene;
    this.sceneTime = 0;
    this.hover = -1;
    this.scanAt = null;
    this.gaze = null;
    this.mood = "none";
    this.face = "plain";
    this.scaleKg = null;
    this.tape = false;
    this.setFocus(null);
    this.fig.left.pull = this.fig.right.pull = null;
    if (scene !== "hello") this.fig.pile = 0;
    if (scene !== "height" && scene !== "body") this.fig.tall = 1;
    if (scene === "week") this.enterWeek();
    this.camera.frame(BOXES[scene], this.inset, this.camera.width > 1 ? 1e-9 : 0);
    this.wake();
  }

  /** The week starts with a wave through all seven. */
  private enterWeek(): void {
    this.waveAt = performance.now() / 1000 + 0.45;
    this.faceDay(this.front);
  }

  setWeek(days: WeekDay[]): void {
    this.weekDays = days;
    this.wake();
  }

  /** Puts a day in front at once, for a new week. */
  faceDay(index: number): void {
    this.front = index;
    this.carousel = (LAST - index) * STEP;
    this.carouselSpeed = 0;
    this.picked = index;
    this.week.forEach((f, i) => {
      f.yaw = this.carousel + (i - LAST) * STEP;
      f.settle();
    });
    this.wake();
  }

  /** Turns the carousel so that this day stands in front. */
  turnTo(index: number): void {
    let k = LAST - index;
    k += Math.round((this.carousel / STEP - k) / 7) * 7; // the short way round
    if (this.still) this.carousel = k * STEP;
    else this.carouselSpeed = (k * STEP - this.carousel) * 3.1;
    this.wake();
  }

  /** "La Ola": one after the other they throw up their arms. */
  wave(): void {
    this.waveAt = performance.now() / 1000;
    this.buzz(12);
    this.wake();
  }

  /** The two goals as arms, from 0 to 1. A hoop that is reached spins and glows. */
  setGoals(left: number, right: number): void {
    this.fig.left.goal = Math.min(left, 1.02);
    this.fig.right.goal = Math.min(right, 1.02);
    this.hoopDone = { left: left >= 1, right: right >= 1 };
    this.wake();
  }

  /** A goal was reached just now: it jumps and a shiver of light runs up the body. Both goals: even more. */
  cheer(both: boolean): void {
    if (this.still) return;
    window.setTimeout(() => {
      this.fig.jump(both ? 1.15 : 0.8);
      this.buzz(both ? 40 : 18);
      FILL.forEach((part, n) =>
        window.setTimeout(() => {
          const o = this.fig.parts[part];
          o.glow = Math.max(o.glow, 0.8);
          o.bulgeSpeed += 1.6;
        }, n * (both ? 7 : 4)),
      );
      if (both) window.setTimeout(() => this.fig.jump(0.9), 900);
      this.wake();
    }, 620);
    this.wake();
  }

  /** A drink: the head tips back for a sip, and a wave of water runs up through the slices, like a glass filling. */
  sip(): void {
    if (this.still) return;
    if (!this.seen) {
      this.sipWaiting = performance.now() / 1000 + 60; // on a phone the drinks card is far below the figure
      return;
    }
    this.sipAt = performance.now() / 1000;
    this.buzz(8);
    this.wake();
  }

  /** How wet a height of the body is during a sip (0 = dry): a band of water that rises from the feet to the head. */
  private wetness(y: number, t: number): number {
    const since = t - this.sipAt;
    if (since < 0 || since > 1.7) return 0;
    const front = (since - 0.2) * 1.05; // figure heights per second
    return Math.exp(-(((y - front) / 0.11) ** 2)) * (1 - smooth(clamp((since - 1.25) / 0.45, 0, 1)));
  }

  setFocus(focus: Focus | null): void {
    this.focus = focus;
    this.focusPlaces = new Set([...this.slices.items.values()].filter((s) => this.inFocus(s)).map((s) => s.n));
    this.wake();
  }

  /** Runs the measuring ring from the head to the feet, once. */
  scan(): void {
    if (this.still || this.scanAt !== null) return;
    this.scanAt = 1.06;
    this.wake();
  }

  /** The shape: -1 = female, 0 = in between, 1 = male. It changes smoothly, with a little hop. Never by weight. */
  setBuild(build: number): void {
    if (build === this.fig.buildGoal) return;
    for (const f of [this.fig, ...this.week]) f.buildGoal = build;
    if (this.still) for (const f of [this.fig, ...this.week]) f.settle();
    else if (this.scene !== "none" && this.scene !== "week") this.fig.jump(0.42);
    this.wake();
  }

  /** Somebody plays with the figure (a tap, a spin, a pull, a jump): it looks funny for a moment. */
  played(): void {
    this.playedAt = performance.now() / 1000;
  }

  /** The plinth gives way for a moment, like a bathroom scale. */
  bump(force: number): void {
    if (this.still) return;
    this.plinth.speed -= force;
    this.wake();
  }

  setHover(slot: number): void {
    if (slot === this.hover) return;
    this.hover = slot;
    if (slot >= 0) this.buzz(3);
    this.handlers.hover?.(slot);
    this.wake();
  }

  /** A tiny buzz on phones that can, only for real fingers. */
  buzz(ms: number): void {
    if (!this.still && this.touch.finger) navigator.vibrate?.(ms);
  }

  /** Where a slice is on the stage, in pixels. */
  onScreen(slot: number): Vec3 {
    return this.camera.project(this.fig.parts[slot].p);
  }

  /** Something happened: draw at full speed again. */
  wake(): void {
    this.awake = performance.now();
    if (!this.raf) {
      this.last = performance.now();
      this.schedule();
    }
  }

  // ---------- the loop ----------

  /**
   * A picture at every frame of the screen while the stage can be seen; none when nobody can see it, and none after
   * two minutes without anything happening (a phone left on the table), until the next touch.
   * Pictures at every second or fourth frame only would save power, but they made Edge stop for half a second
   * again and again (measured 2 Dec 2026). So it is all or nothing.
   */
  private schedule(): void {
    if (this.raf || !this.seen || document.hidden || this.lost || this.scene === "none" || !this.painter) return;
    const idle = (performance.now() - this.awake) / 1000;
    if (idle > (this.still ? 0.4 : REST_S)) return;
    this.raf = requestAnimationFrame((now) => this.draw(now));
  }

  private draw(now: number): void {
    this.raf = 0;
    const real = (now - this.last) / 1000;
    const dt = clamp(real, 0.001, 0.034); // never negative: the clock of the first picture can lie before the wake-up
    this.last = now;
    this.sceneTime += dt;
    this.keepUp(real);
    this.handlers.frame?.(dt);
    if (this.scene === "week") this.updateWeek(dt, now / 1000);
    else this.update(dt, now / 1000);
    this.setLight();
    this.camera.frame(BOXES[this.scene], this.inset, this.still ? 0 : dt);
    this.paint();
    this.schedule();
  }

  /** Counts slow pictures; when there are too many, the drawing gets a little less sharp. */
  private keepUp(seconds: number): void {
    if (seconds > 0.3) return; // a pause (another tab, a long rest), not a slow picture
    this.slowFrames = clamp(this.slowFrames + (seconds > 0.027 ? 1 : -0.5), 0, 40);
    if (this.slowFrames < 30 || this.sharpness >= SHARPNESS.length - 1) return;
    this.sharpness += 1;
    this.slowFrames = 0;
    this.resize();
  }

  private update(dt: number, t: number): void {
    const { fig, touch } = this;
    this.moveScan(dt);
    // it turns back to you when you let go
    if (touch.mode !== "spin") fig.spin += (-5.2 * wrapAngle(fig.yaw) - 2.3 * fig.spin) * dt;
    this.plinth.speed += (-260 * this.plinth.y - 15 * this.plinth.speed) * dt;
    this.plinth.y += this.plinth.speed * dt;
    this.look(dt, t);
    this.hoopSpin += dt * 1.6;
    const over = this.hover >= 0 ? fig.parts[this.hover].p : null;
    for (let i = 0; i < SLOTS.length; i++) {
      const o = fig.parts[i];
      let want = over ? Math.min(1, 0.027 / fig.shape.rx[i]) * Math.exp(-((len(sub(o.p, over)) / 0.05) ** 2)) : 0;
      if (this.focus && this.slices.cover[FILL_OF[i]] && this.focusPlaces.has(FILL_OF[i])) want = Math.max(want, 0.12);
      o.want = want;
    }
    // the scale grows out of the plinth
    this.scaleOn = this.still ? (this.scaleKg === null ? 0 : 1) : ease(this.scaleOn, this.scaleKg === null ? 0 : 1, 7, dt);
    if (this.mood === "move" && !this.still && t > this.nextMove) {
      this.nextMove = t + 1.25;
      fig.jump(0.62);
      [fig.left.goal, fig.right.goal] = fig.left.goal > 0.3 ? [0.12, 0.5] : [0.5, 0.12];
    }
    fig.still = this.still;
    if (this.still) {
      fig.spin = 0;
      fig.yaw = 0;
      this.slices.finish();
      fig.settle();
      return;
    }
    const steps = Math.max(1, Math.ceil(dt * 120));
    for (let k = 0; k < steps; k++) fig.step(dt / steps);
    this.slices.step(dt, () => this.buzz(3));
  }

  /** The ring that measures: every slice it passes lights up. */
  private moveScan(dt: number): void {
    if (this.scanAt === null) return;
    const before = this.scanAt;
    this.scanAt -= dt * 0.95;
    for (const o of this.fig.parts) {
      const y = o.home[1] / this.fig.tall;
      if (y >= before || y < this.scanAt) continue;
      o.glow = 1;
      o.bulgeSpeed += 2.4;
    }
    if (this.scanAt < -0.02) this.scanAt = null;
  }

  /** Where the head and the eyes look: at the finger, at what a screen asks for, or just around. */
  private look(dt: number, t: number): void {
    const { fig, touch, camera } = this;
    const head = camera.project(fig.parts[EYE_SLOT].p);
    const fresh = touch.freshAt > t - 3.5;
    let x = Math.sin(t * 0.43) * Math.sin(t * 0.19) * 0.6;
    let y = Math.sin(t * 0.31) * 0.12;
    if (fresh) {
      x = clamp((touch.x - head[0]) / (camera.width * 0.4), -1, 1);
      y = clamp((touch.y - head[1]) / (camera.height * 0.5), -1, 1);
    }
    if (this.gaze) [x, y] = this.gaze;
    // early and late it sleeps on its feet; a finger wakes it up
    const night = this.scene === "today" && (this.hour < 6.8 || this.hour > 21.6);
    fig.asleep = (night || this.mood === "sleep") && !fresh && !this.gaze;
    if (fig.asleep) [x, y] = [0.25, 0.85 + Math.sin(t * 1.1) * 0.06];
    if (Math.abs(fig.spin) > 15) fig.dizzy = 2; // spun too fast
    const dizzy = Math.min(1, fig.dizzy);
    const turned = wrapAngle(fig.turnAt(0.93));
    fig.head.wantYaw = clamp(x * 0.75 - turned, -0.95, 0.95);
    const sip = t - this.sipAt < 0.95 ? Math.sin(Math.PI * clamp((t - this.sipAt) / 0.95, 0, 1)) : 0; // tips back and comes forward again
    fig.head.wantPitch = clamp(y * 0.42, -0.35, 0.42) - sip * 0.42;
    fig.head.wantRoll = -x * 0.06 + (fig.asleep ? 0.2 : 0) + (dizzy && Math.abs(fig.spin) < 9 ? Math.sin(t * 7) * 0.3 * dizzy : 0);
    fig.eye = dizzy ? [Math.cos(t * 9), Math.sin(t * 9)] : [ease(fig.eye[0], x, 12, dt), ease(fig.eye[1], -y, 12, dt)];
    fig.sway.want = this.still ? 0 : Math.sin(t * 0.5) * 0.008 + touch.lean + dizzy * Math.sin(t * 5.2) * 0.03;
  }

  private updateWeek(dt: number, t: number): void {
    if (this.touch.mode !== "spin" && !this.still) {
      this.carouselSpeed *= Math.exp(-2.6 * dt);
      const near = Math.round(this.carousel / STEP) * STEP;
      if (Math.abs(this.carouselSpeed) < 1.6) this.carouselSpeed += 16 * (near - this.carousel) * dt;
      this.carousel += this.carouselSpeed * dt;
    }
    const front = (((LAST - Math.round(this.carousel / STEP)) % 7) + 7) % 7;
    if (front !== this.picked) {
      this.picked = front;
      this.buzz(6);
      this.handlers.day?.(front);
    }
    const steps = Math.min(2, Math.max(1, Math.ceil(dt * 120)));
    this.week.forEach((f, i) => {
      const day = this.weekDays[i];
      f.still = this.still;
      f.yaw = this.carousel + (i - LAST) * STEP;
      const wave = t - this.waveAt - i * 0.16;
      const up = wave > 0 && wave < 0.55;
      f.left.goal = up ? 1 : Math.min(day.left, 1.02);
      f.right.goal = up ? 1 : Math.min(day.right, 1.02);
      if (wave > 0 && wave < 0.06 && !this.still) f.jump(0.5);
      f.head.wantYaw = Math.cos(f.yaw) > 0.2 ? clamp(wrapAngle(-f.yaw) * 0.6, -0.8, 0.8) : 0;
      if (this.still) f.settle();
      else for (let k = 0; k < steps; k++) f.step(dt / steps);
    });
  }

  // ---------- drawing ----------

  /** The lamp and the colours for this hour. Only worked out again when something changed. */
  private setLight(): void {
    const key = `${this.hour.toFixed(2)}|${this.dark}|${this.scene === "week"}`;
    if (key === this.lightKey) return;
    this.lightKey = key;
    const { light, colours, dark } = this;
    const angle = Math.PI * (1 - dayPart(this.hour));
    const groundHex = dark ? NIGHT : groundAt(this.hour);
    const ground = toLinear(groundHex);
    const wide = this.scene === "week" ? 1.5 : 0.92;
    light.lamp = norm([Math.cos(angle) * 0.95, 0.42 + 0.72 * Math.sin(angle), 0.72]);
    light.lampSee = mat4Mul(mat4Ortho(wide, wide, 0.5, 7), mat4Look(add([0, 0.5, 0], mul(light.lamp, 3.4)), [0, 0.5, 0]));
    const warm = 1 - Math.sin(angle);
    if (dark) {
      Object.assign(light, { sky: [0.36, 0.4, 0.4], ground: [0.13, 0.17, 0.15], lampCol: [0.5, 0.52, 0.52], rim: [0.3, 0.32, 0.3], floorInk: [0, 0, 0], floorShade: 0.55 });
    } else {
      light.sky = [0.6, 0.6, 0.62];
      light.ground = mul(mix3([0.4, 0.4, 0.4], ground, 0.5), 0.82);
      light.lampCol = [0.54, lerp(0.53, 0.47, warm), lerp(0.5, 0.38, warm)];
      light.rim = mul(ground, 0.28);
      light.floorInk = mul(ground, 0.16);
      light.floorShade = 0.34;
    }
    light.mark = toLinear(dark ? "#4f7a6b" : mixHex(groundHex, "#10281f", 0.5));
    colours.plaster = toLinear(dark ? "#557f70" : mixHex("#ffffff", groundHex, 0.16));
    colours.plinth = toLinear(dark ? "#183b30" : mixHex(groundHex, "#ffffff", 0.5));
    colours.sun = toLinear(dark ? "#e8e6d2" : "#ff9a2e");
    colours.water = toLinear(dark ? "#57b4ea" : "#2388c9"); // --water of tokens.css
    colours.kinds = (dark ? KIND_DARK : KIND_LIGHT).map(toLinear);
  }

  private inFocus(s: { food: string; kind: number }): boolean {
    const f = this.focus;
    return f !== null && ("food" in f ? s.food === f.food : s.kind === f.kind);
  }

  private paint(): void {
    const p = this.painter!;
    p.begin();
    if (this.scene === "week") this.paintWeek();
    else this.paintOne();
    p.draw(this.camera.see, this.camera.eye, this.light);
  }

  private paintWeek(): void {
    this.painter!.put("disc", [0, -0.03, 0], quatY(this.carousel), [0.8, 0.026, 0.8], this.colours.plinth, 0, LOOK.plinth);
    this.week.forEach((f, i) => {
      const a = this.carousel + (i - LAST) * STEP;
      this.paintFigure(f, [Math.sin(a) * RING, 0, Math.cos(a) * RING], 0.86, this.weekDays[i].kinds, i === this.picked ? 0 : 0.12);
    });
  }

  private paintOne(): void {
    const { fig, colours } = this;
    const painter = this.painter!;
    const y = this.plinth.y;
    painter.put("disc", [0, -0.024 + y, 0], quatY(fig.yaw), [0.25, 0.021, 0.25], colours.plinth, 0, LOOK.plinth);
    const lift = this.paintScale(y);
    this.paintFigure(fig, [0, y + lift, 0], 1, null, 0);
    if (this.scene === "today") for (const side of SIDES) this.paintHoop(side);
    if (this.tape) {
      const o = fig.parts[WAIST_SLOT];
      const wide = 1.16 + o.bulge;
      painter.put("thin", o.p, o.q, [fig.shape.rx[WAIST_SLOT] * wide, 0.11, fig.shape.rz[WAIST_SLOT] * wide], colours.sun, 0.5);
    }
    if (this.scanAt !== null) painter.put("thin", [0, this.scanAt * fig.tall, 0], NO_TURN, [0.21, 0.16, 0.19], colours.sun, 0.9);
  }

  /** Half the height of the bathroom scale. */
  private static SCALE_H = 0.024;

  /**
   * The bathroom scale for the question about your weight: a flat box on the plinth with a darker mat on top. The weight
   * is shown on its front (the screen puts the number there, see scaleFront). It dips and springs with the plinth when
   * the weight changes. Returns how high the feet stand.
   */
  private paintScale(y: number): number {
    const on = this.scaleOn;
    if (on < 0.01) return 0;
    const { colours } = this;
    const painter = this.painter!;
    const turn = quatY(this.fig.yaw);
    const h = World.SCALE_H;
    const top = -0.003 + y + 2 * h * on;
    painter.put("disc", [0, top - h * on, 0], turn, [0.2 * on, h * on, 0.16 * on], mix3(colours.plaster, colours.plinth, 0.3), 0.05);
    painter.put("disc", [0, top + 0.001, -0.012], turn, [0.165 * on, 0.002, 0.115 * on], mix3(colours.plaster, colours.eye, 0.16), 0); // the mat
    return 2 * h * on;
  }

  /** Where the front of the bathroom scale is on the stage, in pixels (for the number on it), or null without a scale. */
  scaleFront(): Vec3 | null {
    if (this.scaleOn < 0.2) return null;
    const h = World.SCALE_H * this.scaleOn;
    const front = quatTurn(quatY(this.fig.yaw), [0, 0, 0.16 * this.scaleOn]);
    return this.camera.project([front[0], -0.003 + this.plinth.y + h, front[2]]);
  }

  /** The hoop of a goal: it turns with the body, and spins when the hand has reached it. */
  private paintHoop(side: Side): void {
    const h = handPlace(side, 1);
    const a = this.fig.turnAt(SHOULDER);
    const done = side < 0 ? this.hoopDone.left : this.hoopDone.right;
    const bob = this.still ? 0 : Math.sin((performance.now() / 1000) * 1.4 + side) * 0.006;
    const place: Vec3 = [h[0] * Math.cos(a) + h[2] * Math.sin(a), h[1] + bob, -h[0] * Math.sin(a) + h[2] * Math.cos(a)];
    const turn = quatMul(quatMul(quatY(a + (done && !this.still ? this.hoopSpin * side : 0)), quatAxis([0, 0, 1], side * 0.35)), quatAxis([1, 0, 0], 0.62));
    this.painter!.put("hoop", place, turn, [0.066, 0.066, 0.066], this.colours.kinds[side > 0 ? 0 : 1], done ? 0.55 : 0.08);
  }

  /** One figure. `kinds` = the plain slices of a day of the week; null = the figure with the flying slices. */
  private paintFigure(f: Figure, at: Vec3, k: number, kinds: readonly number[] | null, fade: number): void {
    const { colours, slices } = this;
    const mesh: Shape = kinds ? "small" : "disc";
    const put = (shape: Shape, p: Vec3, q: Quat, size: Vec3, col: Vec3, glow: number, edge = 0) =>
      this.painter!.put(shape, [at[0] + p[0] * k, at[1] + p[1] * k, at[2] + p[2] * k], q, [size[0] * k, size[1] * k, size[2] * k], col, glow, LOOK.slice, edge);
    const now = performance.now() / 1000;
    for (let n = 0; n < SLICES; n++) {
      const i = FILL[n];
      const o = f.parts[i];
      const [rx, rz] = [f.shape.rx[i], f.shape.rz[i]];
      const full = kinds ? n < kinds.length : slices.cover[n];
      const wet = kinds ? 0 : this.wetness(o.p[1] / f.tall, now);
      // a sip: rings of water rise up the body, like a glass filling
      if (wet > 0.25) put("thin", o.p, o.q, [rx * (1.1 + o.bulge + wet * 0.06), 0.14, rz * (1.1 + o.bulge + wet * 0.06)], colours.water, 0.35 * wet);
      if (!full) put(mesh, o.p, o.q, [rx * (1 + o.bulge), HALF * f.tall, rz * (1 + o.bulge)], wet ? mix3(colours.plaster, colours.water, wet * 0.45) : colours.plaster, o.glow * 0.8 + o.want * 0.2 + wet * 0.15);
      else if (kinds) {
        const c = colours.kinds[kinds[n]] ?? colours.kinds[4];
        const w = 1.015 + o.bulge;
        put(mesh, o.p, o.q, [rx * w, HALF, rz * w], fade ? mix3(c, colours.plaster, fade) : c, 0.05 + o.glow, 1);
      }
    }
    if (!kinds) this.paintSlices(f, put);
    this.paintThumbs(f, put, kinds);
    const mood = kinds ? (this.weekDays[this.week.indexOf(f)]?.face ?? "plain") : this.moodNow(now);
    this.paintFace(f, put, kinds ? kinds.length > FILL_OF[EYE_SLOT] : slices.cover[FILL_OF[EYE_SLOT]], mood, now);
  }

  /** The face of this moment: sleeping comes first, then playing, then what the screen says. */
  private moodNow(t: number): FaceMood {
    if (this.fig.asleep) return "calm";
    if (t - this.playedAt < 2.6 || this.fig.dizzy > 0) {
      if (t - this.funnyFrom > 3.2) this.funnyFrom = t; // a new round of playing: it winks again
      return "funny";
    }
    if (this.mood === "move") return "funny";
    if (this.mood === "sleep") return "sleepy";
    return this.face;
  }

  /**
   * The thumbs of the mittens: a small round piece at the front of each hand, in the colour of the slice it sits on.
   * Pure looks: the hands are still slices of the day like all the others.
   */
  private paintThumbs(f: Figure, put: (shape: Shape, p: Vec3, q: Quat, size: Vec3, col: Vec3, glow: number) => void, kinds: readonly number[] | null): void {
    const { colours, slices } = this;
    THUMB_SLOTS.forEach((slot) => {
      const o = f.parts[slot];
      const n = FILL_OF[slot];
      const item = kinds ? null : slices.cover[n] ? slices.onPlace(n) : null;
      const colour = kinds ? (n < kinds.length ? (colours.kinds[kinds[n]] ?? colours.kinds[4]) : colours.plaster) : item && !item.planned ? colours.kinds[item.kind] : colours.plaster;
      const turn = quatMul(o.q, quatAxis([1, 0, 0], -0.75)); // points down to the fingertips and forward
      const place = add(o.p, quatTurn(o.q, [0, -0.006, f.shape.rz[slot] * 0.86]));
      put("ball", add(place, quatTurn(turn, [0, -0.008, 0])), turn, [0.0075, 0.0135, 0.0072].map((v) => v * (1 + o.bulge)) as Vec3, colour, o.glow * 0.8);
    });
  }

  /** The coloured slices: those on the body, those in the air, and those that leave. */
  private paintSlices(f: Figure, put: (shape: Shape, p: Vec3, q: Quat, size: Vec3, col: Vec3, glow: number, edge?: number) => void): void {
    const { colours, slices, focus } = this;
    for (const s of slices.items.values()) {
      const spot = slices.spot(s.n);
      const colour = colours.kinds[s.kind];
      if (s.fly) {
        if (s.fly.t < 0 && s.fly.small < 1) continue; // still waiting for its turn
        put("disc", s.p, s.q, [lerp(0.045, spot.rx, s.grow), HALF, lerp(0.045, spot.rz, s.grow)], colour, 0.25, 1);
        continue;
      }
      const o = spot.part >= 0 ? f.parts[spot.part] : null;
      const w = 1.015 + (o ? o.bulge : 0);
      const lifted = this.inFocus(s);
      const wet = this.wetness(spot.p[1] / f.tall, performance.now() / 1000);
      const glow = (o ? o.glow + o.want * 0.22 : 0) + (lifted ? 0.22 : 0.04) + wet * 0.2; // brighter as the water passes
      if (s.planned) {
        // planned, not eaten yet: a plain slice with a ring in the colour it will have
        put("disc", spot.p, spot.q, [spot.rx * w, HALF * 1.03, spot.rz * w], mix3(colours.plaster, colour, 0.14), glow * 0.6);
        put("thin", spot.p, spot.q, [spot.rx * (w + 0.035), 0.09, spot.rz * (w + 0.035)], colour, 0.12);
        continue;
      }
      const base = focus && !lifted ? mix3(colour, colours.plaster, 0.62) : colour;
      put("disc", spot.p, spot.q, [spot.rx * w, HALF * 1.03, spot.rz * w], base, glow, 1);
    }
    for (const s of slices.leaving) put("disc", s.p, s.q, [0.045 * s.grow, HALF * s.grow, 0.045 * s.grow], colours.kinds[s.kind], 0.1, 1);
  }

  /**
   * The face: two eyes on the widest slice of the head (they blink and look where the head looks), eyebrows on the
   * slice above and a mouth two slices below. Drawn bold, so a face reads even on a small phone.
   *   plain: a soft smile        funny: a big open grin, eyebrows jumping, one wink
   *   hungry: brows up in the middle, a small "o"       happy: closed smiling eyes, a smile
   *   sleepy: heavy eyelids, a slow yawn                calm: closed eyes, a small smile
   */
  private paintFace(f: Figure, put: (shape: Shape, p: Vec3, q: Quat, size: Vec3, col: Vec3, glow: number) => void, full: boolean, mood: FaceMood, t: number): void {
    const there = 1 - clamp(f.pile * 3, 0, 1);
    if (there < 0.02) return;
    const colour = this.dark && !full ? this.colours.eyeNight : this.colours.eye;
    const still = this.still;
    const blink = Math.max(0.12, 1 - Math.sin(f.blink * Math.PI));
    const wink = mood === "funny" && t - this.funnyFrom > 0.15 && t - this.funnyFrom < 0.6;
    const yawn = mood === "sleepy" && !still ? Math.max(0, Math.sin(((t % 6) / 1.8) * Math.PI)) * ((t % 6) < 1.8 ? 1 : 0) : 0;
    /** A ball on one slice of the head, at a place in its own frame, turned by `roll` (seen from the front). */
    const dot = (slot: number, x: number, y: number, size: Vec3, roll = 0) => {
      const o = f.parts[slot];
      const z = f.shape.rz[slot] + 0.0016;
      const q = roll ? quatMul(o.q, quatAxis([0, 0, 1], roll)) : o.q;
      put("ball", add(o.p, quatTurn(o.q, [x, y, z])), q, [size[0] * there, size[1] * there, size[2] * there], colour, 0);
    };

    // the eyes
    const eyeOpen = mood === "happy" || mood === "calm" ? 0.2 : mood === "sleepy" ? 0.42 * blink : blink;
    const eyeUp = mood === "happy" ? 0.003 : 0;
    const o = f.parts[EYE_SLOT];
    for (const side of SIDES) {
      const open = wink && side < 0 ? 0.14 : eyeOpen;
      put("ball", add(o.p, quatTurn(o.q, [side * 0.0225 + f.eye[0] * 0.006, 0.006 + eyeUp + f.eye[1] * 0.006, 0.0685])), o.q, [0.0078 * there, 0.0122 * open * there, 0.0045 * there], colour, 0);
    }

    // the eyebrows. `tilt` lifts the outer ends (a minus lifts the inner ends: worried, or hungry here)
    const bounce = mood === "funny" && !still ? Math.abs(Math.sin(t * 9)) * 0.003 : 0;
    const [lift, tilt] = { plain: [0, -0.06], funny: [0.004 + bounce, 0.16], hungry: [0.002, -0.34], happy: [0.003, 0.08], sleepy: [-0.0025, -0.12], calm: [-0.001, -0.04] }[mood];
    for (const side of SIDES) dot(EYE_SLOT + 1, side * 0.0225, 0.0012 + lift, [0.0118, 0.0033, 0.0034], side * tilt);

    // the mouth: a smile is five dots on a curve; an open mouth is one dark oval
    const mouth = EYE_SLOT - 2;
    const smile = (half: number, curve: number) => {
      for (let k = -2; k <= 2; k++) {
        const x = (k / 2) * half;
        dot(mouth, x, curve * (k / 2) ** 2 - curve * 0.4, [0.0044, 0.0033, 0.003], Math.atan(2 * curve * (k / 2) / half) * 0.9);
      }
    };
    if (mood === "plain") smile(0.013, 0.003);
    else if (mood === "happy") smile(0.017, 0.0065);
    else if (mood === "calm") smile(0.009, 0.0018);
    else if (mood === "funny") {
      smile(0.019, 0.0075);
      dot(mouth, 0, -0.0035, [0.0105, 0.0055, 0.0028]); // the open grin
    } else if (mood === "hungry") dot(mouth, 0, -0.001, [0.0068, 0.008, 0.003]); // a small "o"
    else if (yawn > 0.05) dot(mouth, 0, -0.002, [0.0058, 0.0035 + 0.0075 * yawn, 0.003]); // sleepy: a slow yawn
    else smile(0.009, 0);
  }

  /** Where a day of the week stands on the stage: the edge of the plate in front of its feet, and how near it is (-1 to 1). */
  weekSpot(index: number): { x: number; y: number; near: number } {
    const a = this.carousel + (index - LAST) * STEP;
    const [x, y] = this.camera.project([Math.sin(a) * 0.71, 0, Math.cos(a) * 0.71]);
    return { x, y, near: Math.cos(a) };
  }

  // ---------- for touch.ts ----------

  /** The slice nearest to a point of the stage, or -1 when none is within `reach` pixels. */
  nearest(x: number, y: number, reach: number): number {
    let best = -1;
    let distance = reach;
    for (let i = 0; i < SLOTS.length; i++) {
      const p = this.onScreen(i);
      const dx = Math.max(0, Math.abs(x - p[0]) - this.fig.shape.rx[i] * this.camera.pixelsPerHeight(p[2]) * 0.9);
      const d = Math.hypot(dx, y - p[1]) + (p[2] - this.camera.dist) * 10; // what is in front wins
      if (d < distance) {
        distance = d;
        best = i;
      }
    }
    return best;
  }

  /** The day of the week under a point of the stage, or -1. */
  dayAt(x: number): number {
    const found = this.week
      .map((_f, i) => {
        const a = this.carousel + (i - LAST) * STEP;
        const p = this.camera.project([Math.sin(a) * RING, 0.45, Math.cos(a) * RING]);
        return { i, d: Math.abs(p[0] - x) + (Math.cos(a) < 0 ? 30 : 0) };
      })
      .sort((a, b) => a.d - b.d)[0];
    return found.d < 60 ? found.i : -1;
  }
}
