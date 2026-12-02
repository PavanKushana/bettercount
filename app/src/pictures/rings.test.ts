/**
 * rings.test.ts - checks where the nuts lie on their plate.
 * Run with: npm test
 */
import { describe, expect, it } from "vitest";
import { MAX_DRAWN } from "../lib/nuts";
import { ringPlaces, ringsFor } from "./rings";

const far = (p: { x: number; y: number }) => Math.hypot(p.x, p.y);
const reach = (count: number) => Math.max(...ringPlaces(count).map(far));

describe("rings on a plate", () => {
  it("every piece has its place", () => {
    expect(ringPlaces(0)).toEqual([]);
    expect(ringPlaces(1)).toEqual([{ x: 0, y: 0 }]);
    for (let n = 1; n <= MAX_DRAWN; n++) expect(ringPlaces(n)).toHaveLength(n);
  });

  it("seven are one in the middle and six around it", () => {
    const [middle, ...around] = ringPlaces(7).map(far);
    expect(middle).toBe(0);
    for (const r of around) expect(r).toBeCloseTo(1);
  });

  it("no two pieces lie on each other", () => {
    for (let n = 2; n <= MAX_DRAWN; n++) {
      const pts = ringPlaces(n);
      let closest = Infinity;
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) closest = Math.min(closest, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
      expect(closest, `${n} pieces`).toBeGreaterThan(0.84); // 1 = the size of one piece
    }
  });

  it("the circle of an amount goes around all its pieces", () => {
    // the plate draws the circle at ringsFor + 0.55: the middle of every piece is well inside
    for (let n = 2; n <= MAX_DRAWN; n++) expect(ringsFor(n) + 0.55 - reach(n), `${n} pieces`).toBeGreaterThan(0.2);
  });

  it("the outermost ring goes all the way round", () => {
    for (let n = 6; n <= MAX_DRAWN; n++) {
      const pts = ringPlaces(n);
      const r = reach(n);
      const angles = pts.filter((p) => far(p) > r - 0.01).map((p) => Math.atan2(p.y, p.x)).sort((a, b) => a - b);
      const gaps = angles.map((a, i) => (angles[(i + 1) % angles.length] - a + Math.PI * 2) % (Math.PI * 2));
      expect(Math.max(...gaps) * r, `${n} pieces`).toBeLessThan(1.5);
    }
  });

  it("twice as much food covers about twice the area", () => {
    for (const n of [20, 50, 100]) {
      const area = (count: number) => (ringsFor(count) + 0.5) ** 2;
      expect(area(n * 2) / area(n)).toBeGreaterThan(1.9);
      expect(area(n * 2) / area(n)).toBeLessThan(2.1);
    }
  });
});
