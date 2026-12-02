/**
 * camera.ts - the camera in front of the stage. A scene says which box has to fit into the picture, and the camera
 * glides to the right distance. It also translates between places in 3D and points on the screen.
 */
import { add, cross, lerp, mat4Look, mat4Mul, mat4Perspective, mul, norm, sub, type Vec3 } from "./maths";

/** The part of the world that has to fit (in figure heights), and how far above the middle the camera stands. */
export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  up: number;
  deep: number; // extra distance, for scenes that reach towards the camera
}

/** Pixels at the edges of the stage that are covered by other things. */
export interface Inset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const FOV = 0.36; // a long lens: calm, little distortion

export class Camera {
  width = 1;
  height = 1;
  at: Vec3 = [0, 0.56, 0];
  dist = 4.6;
  up = 0.085;
  eye: Vec3 = [0, 0.6, 4];
  see: Float32Array = new Float32Array(16);

  /** Glides towards the view of a box. dt = 0 jumps there at once. */
  frame(box: Box, inset: Inset, dt: number): void {
    const free = { w: Math.max(80, this.width - inset.left - inset.right), h: Math.max(80, this.height - inset.top - inset.bottom) };
    const perPixel = Math.max((box.x1 - box.x0) / free.w, (box.y1 - box.y0) / free.h); // figure heights
    const dist = (perPixel * this.height) / 2 / Math.tan(FOV / 2) + box.deep;
    const middleX = inset.left + free.w / 2;
    const middleY = inset.top + free.h / 2;
    const at: Vec3 = [(box.x0 + box.x1) / 2 - (middleX - this.width / 2) * perPixel, (box.y0 + box.y1) / 2 + (middleY - this.height / 2) * perPixel, 0];
    const s = dt <= 0 ? 1 : 1 - Math.exp(-4.5 * dt);
    this.dist = lerp(this.dist, dist, s);
    this.up = lerp(this.up, box.up, s);
    this.at = [lerp(this.at[0], at[0], s), lerp(this.at[1], at[1], s), 0];
    this.eye = [this.at[0], this.at[1] + Math.sin(this.up) * this.dist, Math.cos(this.up) * this.dist];
    this.see = mat4Mul(mat4Perspective(FOV, this.width / this.height, 0.3, 14), mat4Look(this.eye, this.at));
  }

  /** Where a place is on the stage, in pixels, and how far away it is. */
  project(p: Vec3): Vec3 {
    const m = this.see;
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15] || 1;
    return [((x / w) * 0.5 + 0.5) * this.width, (0.5 - (y / w) * 0.5) * this.height, w];
  }

  /** The place under a point of the stage, on an invisible wall at depth z. */
  unproject(x: number, y: number, z: number): Vec3 {
    const ahead = norm(sub(this.at, this.eye));
    const right = norm(cross(ahead, [0, 1, 0]));
    const up = cross(right, ahead);
    const t = Math.tan(FOV / 2);
    const nx = ((x / this.width) * 2 - 1) * t * (this.width / this.height);
    const ny = (1 - (y / this.height) * 2) * t;
    const dir = norm(add(add(ahead, mul(right, nx)), mul(up, ny)));
    return add(this.eye, mul(dir, (z - this.eye[2]) / dir[2]));
  }

  /** How many pixels one figure height has at this distance. */
  pixelsPerHeight(w: number): number {
    return this.height / (2 * Math.tan(FOV / 2) * w);
  }
}
