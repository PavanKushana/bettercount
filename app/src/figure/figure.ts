/**
 * figure.ts - one living figure: every slice is a small spring that pulls itself to its place on the skeleton and also
 * pulls its neighbours, so a push runs through the body as a wave. The body twists when it is spun (a chain of springs
 * from the feet to the head), arms can be pulled, and it breathes, blinks, jumps and looks around.
 * Its shape (female, male, or the one in between) changes smoothly when it is told to.
 */
import {
  add, clamp, curve, curveDirection, dot, ease, len, lerp, mul, norm, NO_TURN, quatAxis, quatFromUp, quatMix, quatMul, quatTurn, quatY,
  smooth, sub, type Quat, type Vec3,
} from "./maths";
import { armPose, bendThrough, bodyShape, FILL_OF, FOREARM, HIP, NECK, SHOULDER, SIDES, SLOTS, SPINE, SPINE_FROM, UPPER_ARM, type BodyShape, type Side } from "./skeleton";

/** Where one slice is right now. */
export interface Part {
  p: Vec3; // place
  v: Vec3; // speed
  q: Quat; // turn
  home: Vec3; // where it wants to be
  homeTurn: Quat;
  bulge: number; // how much wider it is than normal (0.3 = 30 %)
  bulgeSpeed: number;
  want: number; // the bulge it should have (a finger is near)
  glow: number; // 1 = just touched by something, fades out
}

interface Arm {
  at: number; // 0 = hanging, 1 = up in the hoop
  speed: number;
  goal: number;
  pull: Vec3 | null; // a finger holds the hand here
  swing: number; // to the front or the back, after letting go
}

const TURNS = 18; // levels of the body that can twist against each other
const JUMP_SPEED = 1.36;
const GRAVITY = 6.4;

/** The seven little piles the slices lie in before they become a body: [pile, height in it]. */
const PILE = SLOTS.map((_s, i) => [FILL_OF[i] % 7, Math.floor(FILL_OF[i] / 7)] as const);

export class Figure {
  parts: Part[] = SLOTS.map(() => ({
    p: [0, 0, 0], v: [0, 0, 0], q: [...NO_TURN], home: [0, 0, 0], homeTurn: [...NO_TURN], bulge: 0, bulgeSpeed: 0, want: 0, glow: 0,
  }));
  /** The turn of the plinth and its speed. */
  yaw = 0;
  spin = 0;
  turns = new Float32Array(TURNS);
  private turnSpeed = new Float32Array(TURNS);
  left: Arm = { at: 0, speed: 0, goal: 0, pull: null, swing: 0 };
  right: Arm = { at: 0, speed: 0, goal: 0, pull: null, swing: 0 };
  head = { yaw: 0, pitch: 0, roll: 0, wantYaw: 0, wantPitch: 0, wantRoll: 0 };
  eye: [number, number] = [0, 0];
  hip = { y: 0, speed: 0 }; // crouching and landing
  sway = { x: 0, speed: 0, want: 0 };
  jumpAt = -9;
  jumpHigh = 0;
  breath = 0;
  blink = 0;
  private nextBlink = 2;
  /** 1 = all slices lie in piles on the plinth, 0 = they form the body. */
  pile = 0;
  /** How tall it stands, for the question about your height. */
  tall = 1;
  /** The shape: -1 = female, 0 = in between, 1 = male. It moves to `buildGoal` by itself. */
  build = 0;
  buildGoal = 0;
  shape: BodyShape = bodyShape(0);
  time = 0;
  /** Reduced motion: no breathing. */
  still = false;
  /** A calmer twist without swinging, for the seven figures of the week. */
  simple = false;
  patted = false;
  asleep = false;
  dizzy = 0;

  arm(side: Side): Arm {
    return side < 0 ? this.left : this.right;
  }

  /** The angle of the body at a height: the levels follow the plinth one after the other, like a spring toy. */
  turnAt(height: number): number {
    const f = clamp(height, 0, 0.999) * (TURNS - 1);
    const i = Math.floor(f);
    return lerp(this.turns[i], this.turns[Math.min(TURNS - 1, i + 1)], f - i);
  }

  /** How high the jump carries a part. The upper parts leave first and land first, so the body stretches. */
  private jumpLift(height: number): number {
    const t = this.time - this.jumpAt - (1 - height) * 0.07;
    if (t < 0 || !this.jumpHigh) return 0;
    return Math.max(0, JUMP_SPEED * this.jumpHigh * t - (GRAVITY * t * t) / 2);
  }

  /** A point of the spine, t from 0 (hips) to 1 (neck). */
  private spine(t: number): Vec3 {
    return [lerp(this.sway.x * 0.5, this.sway.x * 1.15, t * t), SPINE_FROM + this.hip.y + t * SPINE, 0];
  }

  /** Place and turn of a leg slice. */
  private legPart(i: number): [Vec3, Quat] {
    const s = SLOTS[i];
    const fwd = this.shape.fwd[i];
    const ankle: Vec3 = [s.side * 0.067, 0.05, 0];
    if (s.y < 0.05) return [[ankle[0], s.y, fwd], NO_TURN]; // the foot stays flat
    const hip: Vec3 = [s.side * this.shape.hipX + this.sway.x * 0.5, HIP + this.hip.y, 0];
    const full = HIP - 0.05;
    const now = Math.min(Math.hypot(hip[0] - ankle[0], hip[1] - ankle[1]), full);
    const knee = Math.sqrt(Math.max(0, (full / 2) ** 2 - (now / 2) ** 2)) * 1.1; // a shorter leg bends
    const middle: Vec3 = [lerp(ankle[0], hip[0], 0.5) + s.side * knee * 0.35, lerp(ankle[1], hip[1], 0.5), knee];
    const bend = bendThrough(ankle, middle, hip);
    const t = (s.y - 0.05) / full;
    const p = curve(ankle, bend, hip, t);
    return [[p[0], p[1], p[2] + fwd], quatFromUp(curveDirection(ankle, bend, hip, t))];
  }

  /** Place and turn of an arm slice. A pulled hand stays in the finger; the elbow is worked out from it. */
  private armPart(i: number, breath: number): [Vec3, Quat] {
    const s = SLOTS[i];
    const side = s.side as Side;
    const arm = this.arm(side);
    const top = this.spine((SHOULDER - SPINE_FROM) / SPINE);
    const shoulder: Vec3 = [top[0] + side * this.shape.shoulderX, top[1] + breath * 0.006, 0];
    let elbow: Vec3;
    let hand: Vec3;
    if (arm.pull) {
      const to = sub(arm.pull, shoulder);
      const far = clamp(len(to), 0.12, 0.62);
      const dir = norm(to);
      const stretch = Math.max(1, far / 0.392); // further than the arm is long: it stretches like a spring
      const [l1, l2] = [UPPER_ARM * stretch, FOREARM * stretch];
      const down: Vec3 = [side * 0.5, -1, -0.25];
      const pole = norm(sub(down, mul(dir, dot(down, dir)))); // the elbow points down and out
      const cos = clamp((l1 * l1 + far * far - l2 * l2) / (2 * l1 * far), -1, 1);
      elbow = add(shoulder, add(mul(dir, l1 * cos), mul(pole, l1 * Math.sqrt(1 - cos * cos))));
      hand = add(shoulder, mul(dir, far));
    } else {
      const [a, b] = armPose(arm.at);
      const w = arm.swing;
      elbow = add(shoulder, mul([side * Math.sin(a), -Math.cos(a) * Math.cos(w), -Math.cos(a) * Math.sin(w)], UPPER_ARM));
      hand = add(elbow, mul([side * Math.sin(a + b), -Math.cos(a + b) * Math.cos(w * 1.6), -Math.cos(a + b) * Math.sin(w * 1.6)], FOREARM));
    }
    const bend = bendThrough(shoulder, elbow, hand);
    return [curve(shoulder, bend, hand, s.y), quatFromUp(mul(curveDirection(shoulder, bend, hand, s.y), -1))];
  }

  /** Place and turn of any slice in the pose of this moment, before the body turns. */
  private posePart(i: number, breath: number): [Vec3, Quat] {
    const s = SLOTS[i];
    if (s.limb === "leg") return this.legPart(i);
    if (s.limb === "arm") return this.armPart(i, breath);
    if (s.limb === "torso") {
      const t = (s.y - SPINE_FROM) / SPINE;
      const c = this.spine(t);
      return [[c[0], c[1] + breath * 0.004 * t, c[2] + this.shape.fwd[i]], quatFromUp([2 * t * this.sway.x * 0.65, SPINE, 0])];
    }
    const part = s.limb === "neck" ? 0.4 : 1;
    const { yaw, pitch, roll } = this.head;
    const q = quatMul(quatMul(quatY(yaw * part), quatAxis([1, 0, 0], pitch * part)), quatAxis([0, 0, 1], roll * part));
    const neck = this.spine((NECK - SPINE_FROM) / SPINE);
    const v = quatTurn(q, [0, s.y - NECK, s.fwd]);
    return [[neck[0] + v[0], neck[1] + breath * 0.005 + v[1], neck[2] + v[2]], q];
  }

  /** Works out where every slice wants to be. */
  private pose(): void {
    const breath = this.still ? 0 : Math.sin(this.breath) * 0.5 + 0.5;
    for (let i = 0; i < SLOTS.length; i++) {
      const s = SLOTS[i];
      const o = this.parts[i];
      const [p, q] = this.posePart(i, breath);
      // the turn of the body at this height, then the jump
      const isArm = s.limb === "arm";
      const a = this.turnAt(isArm ? SHOULDER : s.y);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      o.home = [p[0] * cos + p[2] * sin, (p[1] + this.jumpLift(isArm ? 0.8 : s.y)) * this.tall, -p[0] * sin + p[2] * cos];
      o.homeTurn = quatMul(quatY(a), q);
      if (this.pile > 0) this.intoPile(i, o);
    }
  }

  /** On the way between the body and the piles on the plinth. */
  private intoPile(i: number, o: Part): void {
    const [stack, up] = PILE[i];
    const angle = (stack / 7) * Math.PI * 2;
    const r = stack === 6 ? 0 : 0.135;
    const m = smooth(clamp(this.pile * 2.2 - (FILL_OF[i] / 100) * 1.2, 0, 1)); // the feet leave the piles first
    o.home = [lerp(o.home[0], Math.cos(angle) * r, m), lerp(o.home[1], 0.012 + up * 0.0172, m) + Math.sin(m * Math.PI) * 0.12, lerp(o.home[2], Math.sin(angle) * r, m)];
    o.homeTurn = quatMix(o.homeTurn, NO_TURN, m);
  }

  /** The twist: every level is pulled by the one below and the one above, like a hanging spring. */
  private twist(dt: number): void {
    if (this.simple) {
      for (let i = 0; i < TURNS; i++) this.turns[i] = ease(this.turns[i], this.yaw, 26 - (19 * i) / TURNS, dt);
      return;
    }
    for (let i = 0; i < TURNS; i++) {
      const below = i ? this.turns[i - 1] : this.yaw;
      const above = i < TURNS - 1 ? this.turns[i + 1] : this.turns[i];
      this.turnSpeed[i] += (4200 * (below - 2 * this.turns[i] + above) * (i ? 1 : 1.6) - 5.5 * this.turnSpeed[i]) * dt;
    }
    for (let i = 0; i < TURNS; i++) this.turns[i] += this.turnSpeed[i] * dt;
  }

  /** One small step of everything that moves (call it with at most 1/100 of a second). */
  step(dt: number): void {
    this.time += dt;
    const { head, hip, sway } = this;
    if (!this.still) this.breath += dt * 1.5;
    this.yaw += this.spin * dt;
    this.twist(dt);
    for (const side of SIDES) {
      const a = this.arm(side);
      if (a.pull) continue;
      a.speed += (70 * (a.goal - a.at) - 7.5 * a.speed) * dt;
      a.at += a.speed * dt;
      a.swing = ease(a.swing, 0, 4, dt);
    }
    head.yaw = ease(head.yaw, head.wantYaw, 9, dt);
    head.pitch = ease(head.pitch, head.wantPitch, 9, dt);
    head.roll = ease(head.roll, head.wantRoll, 7, dt);
    hip.speed += (-190 * hip.y - 13 * hip.speed) * dt;
    hip.y += hip.speed * dt;
    sway.speed += (30 * (sway.want - sway.x) - 8 * sway.speed) * dt;
    sway.x += sway.speed * dt;
    if (this.jumpHigh && this.time - this.jumpAt > (2 * JUMP_SPEED * this.jumpHigh) / GRAVITY) this.land();
    if (Math.abs(this.buildGoal - this.build) > 1e-4) {
      // the shape changes smoothly, in about half a second
      this.build = Math.abs(this.buildGoal - this.build) < 0.003 ? this.buildGoal : ease(this.build, this.buildGoal, 6, dt);
      this.shape = bodyShape(this.build);
    }
    this.pose();
    this.pullParts(dt);
    this.eyes(dt);
  }

  /** The springs of the slices. */
  private pullParts(dt: number): void {
    const k = 260; // towards its place
    const damp = 15;
    const near = 190; // towards what the neighbours do
    for (let i = 0; i < SLOTS.length; i++) {
      const s = SLOTS[i];
      const o = this.parts[i];
      const a = s.first ? null : this.parts[i - 1];
      const b = s.last ? null : this.parts[i + 1];
      for (let d = 0; d < 3; d++) {
        const off = o.p[d] - o.home[d];
        let force = -k * off - damp * o.v[d];
        if (a) force += near * (a.p[d] - a.home[d] - off);
        if (b) force += near * (b.p[d] - b.home[d] - off);
        o.v[d] += force * dt;
      }
      o.bulgeSpeed += (240 * (o.want - o.bulge) - 14 * o.bulgeSpeed) * dt;
      o.bulge += o.bulgeSpeed * dt;
      o.glow = Math.max(0, o.glow - dt * 1.4);
      o.q = quatMix(o.q, o.homeTurn, 1 - Math.exp(-26 * dt));
    }
    for (const o of this.parts) for (let d = 0; d < 3; d++) o.p[d] += o.v[d] * dt;
  }

  /** Blinking, and being dizzy wears off. */
  private eyes(dt: number): void {
    this.nextBlink -= dt;
    if (this.nextBlink < 0) {
      this.blink = 1;
      this.nextBlink = 2.2 + Math.random() * 3.4;
    }
    this.dizzy = Math.max(0, this.dizzy - dt);
    this.blink = this.patted || this.asleep ? 0.5 : Math.max(0, this.blink - dt * 6.5);
  }

  /** The end of a jump: knees bend, and every slice feels it. */
  private land(): void {
    this.jumpHigh = 0;
    this.hip.speed -= 0.75;
    for (const o of this.parts) {
      o.v[1] -= 0.35;
      o.bulgeSpeed += 1.4;
    }
  }

  /** Puts every part exactly where it wants to be: at the start, and with reduced motion. */
  settle(): void {
    this.turns.fill(this.yaw);
    this.turnSpeed.fill(0);
    for (const side of SIDES) {
      const a = this.arm(side);
      a.at = a.goal;
      a.speed = 0;
    }
    this.hip.y = this.hip.speed = 0;
    this.build = this.buildGoal;
    this.shape = bodyShape(this.build);
    this.pose();
    for (const o of this.parts) {
      o.p = [...o.home];
      o.v = [0, 0, 0];
      o.q = [...o.homeTurn];
      o.bulge = o.want;
      o.bulgeSpeed = 0;
    }
  }

  jump(high = 1): void {
    if (this.jumpHigh) return;
    this.jumpAt = this.time + 0.07;
    this.jumpHigh = high;
    this.hip.speed -= 0.9 * high;
  }

  /** A push at a point: the slices near it move away and the wave runs through the body. */
  poke(at: Vec3, dir: Vec3, force = 1, reach = 0.09): void {
    for (const o of this.parts) {
      const near = Math.exp(-((len(sub(o.p, at)) / reach) ** 2));
      if (near < 0.02) continue;
      for (let d = 0; d < 3; d++) o.v[d] += dir[d] * near * force;
      o.bulgeSpeed += 2.2 * near * force;
    }
  }

  /** Lets a pulled hand go: the arm starts where the finger left it and springs back. */
  letGo(side: Side): void {
    const arm = this.arm(side);
    if (!arm.pull) return;
    const d = sub(arm.pull, [side * this.shape.shoulderX, SHOULDER, 0]);
    arm.at = clamp((Math.atan2(side * d[0], -d[1]) - 0.2) / 2.3, -0.1, 1.15);
    arm.speed = 0;
    arm.swing = clamp(d[2], -0.3, 0.3);
    arm.pull = null;
  }
}
