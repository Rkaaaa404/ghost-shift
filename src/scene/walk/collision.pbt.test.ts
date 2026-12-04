import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { boxDistance, isClear, resolveMove, WALK_BOXES, WALK_OBSTACLES, type Box } from './collision';
import { MAX_STEP, PLAYER_RADIUS, ROOM_BOUNDS } from './walk-constants';

/** P-N2: every valid start and every step of at most MAX_STEP ends valid, on the segment's side. */

interface Point {
  x: number;
  z: number;
}

type Branch = 'inside' | 'face' | 'corner' | 'bounds';

const counts: Record<Branch, number> = { inside: 0, face: 0, corner: 0, bounds: 0 };
const r = PLAYER_RADIUS;
const OBSTACLE_LIST: Box[] = Object.values(WALK_BOXES);

function valid(p: Point): boolean {
  return isClear(p, r, WALK_OBSTACLES, ROOM_BOUNDS);
}

const insideArb = fc
  .record({ x: fc.double({ min: ROOM_BOUNDS.minX, max: ROOM_BOUNDS.maxX, noNaN: true }), z: fc.double({ min: ROOM_BOUNDS.minZ, max: ROOM_BOUNDS.maxZ, noNaN: true }) })
  .filter(valid)
  .map((p) => ({ branch: 'inside' as const, p }));

const faceArb = fc
  .record({
    box: fc.constantFrom(...OBSTACLE_LIST),
    side: fc.integer({ min: 0, max: 3 }),
    t: fc.double({ min: 0, max: 1, noNaN: true }),
    gap: fc.double({ min: 0, max: 0.02, noNaN: true }),
  })
  .map(({ box, side, t, gap }) => {
    const x = box.minX + t * (box.maxX - box.minX);
    const z = box.minZ + t * (box.maxZ - box.minZ);
    const p =
      side === 0
        ? { x, z: box.maxZ + r + gap }
        : side === 1
          ? { x, z: box.minZ - r - gap }
          : side === 2
            ? { x: box.maxX + r + gap, z }
            : { x: box.minX - r - gap, z };
    return { branch: 'face' as const, p };
  })
  .filter(({ p }) => valid(p));

const cornerArb = fc
  .record({
    box: fc.constantFrom(...OBSTACLE_LIST),
    sx: fc.constantFrom(-1, 1),
    sz: fc.constantFrom(-1, 1),
    gap: fc.double({ min: 0, max: 0.02, noNaN: true }),
  })
  .map(({ box, sx, sz, gap }) => {
    const x = sx > 0 ? box.maxX + r + gap : box.minX - r - gap;
    const z = sz > 0 ? box.maxZ + r + gap : box.minZ - r - gap;
    return { branch: 'corner' as const, p: { x, z } };
  })
  .filter(({ p }) => valid(p));

const boundsArb = fc
  .record({
    edge: fc.constantFrom('minX', 'maxX'),
    z: fc.double({ min: ROOM_BOUNDS.minZ, max: ROOM_BOUNDS.maxZ, noNaN: true }),
    gap: fc.double({ min: 0, max: 0.02, noNaN: true }),
  })
  .map(({ edge, z, gap }) => {
    const x = edge === 'minX' ? ROOM_BOUNDS.minX + r + gap : ROOM_BOUNDS.maxX - r - gap;
    return { branch: 'bounds' as const, p: { x, z } };
  })
  .filter(({ p }) => valid(p));

const startArb = fc.oneof(
  { weight: 4, arbitrary: insideArb },
  { weight: 3, arbitrary: faceArb },
  { weight: 2, arbitrary: cornerArb },
  { weight: 2, arbitrary: boundsArb },
);

const stepArb = fc.record({
  len: fc.oneof({ weight: 1, arbitrary: fc.constant(0) }, { weight: 9, arbitrary: fc.double({ min: 0, max: MAX_STEP, noNaN: true }) }),
  ang: fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
});

describe('collision property (P-N2)', () => {
  it('every valid start and step of at most MAX_STEP ends valid, inside the step, at least the radius from every box', () => {
    fc.assert(
      fc.property(startArb, stepArb, ({ branch, p }, { len, ang }) => {
        counts[branch]++;
        const to = { x: p.x + len * Math.cos(ang), z: p.z + len * Math.sin(ang) };
        const out = resolveMove(p, to, r, WALK_OBSTACLES, ROOM_BOUNDS);
        if (!valid(out)) return false;
        if (Math.hypot(out.x - p.x, out.z - p.z) > len + 1e-9) return false;
        for (const b of OBSTACLE_LIST) if (boxDistance(out, b) < r - 1e-9) return false;
        if (len === 0 && (out.x !== p.x || out.z !== p.z)) return false;
        return true;
      }),
      { numRuns: 200 },
    );
    for (const k of Object.keys(counts) as Branch[]) {
      expect(counts[k], k).toBeGreaterThan(0);
    }
  });
});
