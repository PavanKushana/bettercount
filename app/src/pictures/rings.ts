/**
 * rings.ts - where the nuts lie on their plate: one to five in the middle, and rings around them.
 * The rings share the pieces, so none is ever half empty: one more piece, and the others make a little room.
 * Every piece has nearly the same room: twice as much food covers twice the area.
 * Pure maths, see rings.test.ts.
 */

/** A place on the plate. 1 = the size of one piece, 0/0 = the middle. */
export interface Place {
  x: number;
  y: number;
}

/** How far the innermost pieces are from the middle, when there is one, two ... five of them. */
const CORE = [0, 0.5, 0.577, 0.707, 0.851];

/** How many pieces fit side by side into the middle and into every ring around it. */
function seats(core: number, rings: number): number[] {
  return [core, ...Array.from({ length: rings }, (_, k) => Math.floor(2 * Math.PI * (CORE[core - 1] + k + 1)))];
}

interface Arrangement {
  core: number; // pieces in the middle
  rings: number[]; // seats in the middle and in every ring
  total: number; // all seats
}

/** The arrangement that so many pieces fill best. */
function arrangement(count: number): Arrangement {
  let best: Arrangement = { core: 1, rings: [1], total: 1 };
  let bestOff = Infinity;
  for (let core = 1; core <= CORE.length; core++) {
    for (let k = 0; ; k++) {
      const rings = seats(core, k);
      const total = rings.reduce((a, b) => a + b, 0);
      const off = Math.abs(Math.log(count / total));
      if (off < bestOff) {
        best = { core, rings, total };
        bestOff = off;
      }
      if (total >= count) break;
    }
  }
  return best;
}

/** How far out a heap of so many pieces reaches: to the middle of its outermost pieces. */
export function ringsFor(count: number): number {
  return count <= 1 ? 0 : (Math.sqrt(12 * count - 3) - 3) / 6;
}

/** The places of so many pieces, from the middle outwards. */
export function ringPlaces(count: number): Place[] {
  if (count < 1) return [];
  const { core, rings, total } = arrangement(count);
  const scale = Math.sqrt(count / total); // a little closer together, or a little further apart
  const places: Place[] = [];
  let before = 0;
  rings.forEach((room, k) => {
    before += room;
    const here = Math.round((count * before) / total) - places.length;
    const r = (CORE[core - 1] + k) * scale;
    for (let j = 0; j < here; j++) {
      // every ring starts a bit further round, so the pieces do not stand in straight lines
      const angle = (j / here) * Math.PI * 2 + k * 0.37;
      places.push({ x: r * Math.cos(angle), y: r * Math.sin(angle) });
    }
  });
  return places;
}
