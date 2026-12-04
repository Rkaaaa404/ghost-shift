import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PART_ORDER } from '../witness-parts';
import { boxDistance, WALK_BOXES } from './collision';
import { nearestWitness } from './proximity';
import { REACH } from './walk-constants';

/** P-N3: a witness is returned only within REACH, and no other witness is nearer. */

type Branch = 'within' | 'justBeyond' | 'far' | 'seam';

const counts: Record<Branch, number> = { within: 0, justBeyond: 0, far: 0, seam: 0 };

/** A point at a given distance from a box, in a direction taken from `angle` (0 to 1 turn). */
function pointNear(boxName: (typeof PART_ORDER)[number], dist: number, angle: number): { x: number; z: number } {
  const b = WALK_BOXES[boxName];
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  // Walk out of the box along the direction until the box distance reaches `dist`.
  const dx = Math.cos(angle * 2 * Math.PI);
  const dz = Math.sin(angle * 2 * Math.PI);
  const halfX = (b.maxX - b.minX) / 2;
  const halfZ = (b.maxZ - b.minZ) / 2;
  let lo = 0;
  let hi = 20;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const p = { x: cx + dx * (halfX + mid), z: cz + dz * (halfZ + mid) };
    if (boxDistance(p, b) < dist) lo = mid;
    else hi = mid;
  }
  return { x: cx + dx * (halfX + hi), z: cz + dz * (halfZ + hi) };
}

const witnessArb = fc.constantFrom(...PART_ORDER);
const angleArb = fc.double({ min: 0, max: 1, noNaN: true });

const arb = fc.oneof(
  {
    weight: 4,
    arbitrary: fc
      .record({ w: witnessArb, d: fc.double({ min: 0, max: REACH * 0.95, noNaN: true }), a: angleArb })
      .map(({ w, d, a }) => ({ branch: 'within' as const, p: pointNear(w, d, a) })),
  },
  {
    weight: 2,
    arbitrary: fc
      .record({ w: witnessArb, d: fc.double({ min: REACH + 0.001, max: REACH + 0.05, noNaN: true }), a: angleArb })
      .map(({ w, d, a }) => ({ branch: 'justBeyond' as const, p: pointNear(w, d, a) })),
  },
  {
    weight: 2,
    arbitrary: fc
      .record({ x: fc.double({ min: -30, max: 30, noNaN: true }), z: fc.double({ min: -30, max: 30, noNaN: true }) })
      .map((p) => ({ branch: 'far' as const, p })),
  },
  {
    weight: 2,
    arbitrary: fc
      .record({ x: fc.double({ min: 2.4, max: 2.7, noNaN: true }), z: fc.double({ min: -1.6, max: -1.2, noNaN: true }) })
      .map((p) => ({ branch: 'seam' as const, p })),
  },
);

function brute(p: { x: number; z: number }, reach: number) {
  let best: (typeof PART_ORDER)[number] | null = null;
  let bestD = Infinity;
  for (const w of PART_ORDER) {
    const d = boxDistance(p, WALK_BOXES[w]);
    if (d < bestD) {
      bestD = d;
      best = w;
    }
  }
  return bestD <= reach ? best : null;
}

describe('nearestWitness property (P-N3)', () => {
  it('returns a witness only within REACH, and never one that another witness beats', () => {
    fc.assert(
      fc.property(arb, ({ branch, p }) => {
        counts[branch]++;
        const got = nearestWitness(p, REACH);
        if (got !== null && boxDistance(p, WALK_BOXES[got]) > REACH) return false;
        if (got !== null) {
          const d = boxDistance(p, WALK_BOXES[got]);
          for (const w of PART_ORDER) {
            const other = boxDistance(p, WALK_BOXES[w]);
            if (other < d) return false;
          }
        }
        return got === brute(p, REACH);
      }),
      { numRuns: 200 },
    );
    for (const k of Object.keys(counts) as Branch[]) {
      expect(counts[k], k).toBeGreaterThan(0);
    }
  });
});
