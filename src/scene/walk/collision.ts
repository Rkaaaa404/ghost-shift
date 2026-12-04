/**
 * Floor-plane collision (night-atmosphere, requirement 3). A circle of `radius` against
 * axis-aligned boxes and the room bounds. Pure: no React, no three, no DOM.
 *
 * A move is split into an x part and a z part. Each part keeps the furthest point along
 * its segment that is still clear, found by bisection. So a move stops at a face and a
 * move along a face keeps its parallel part. Steps are at most MAX_STEP (0.25 m), far
 * shorter than any hit box, so a move cannot pass through one.
 */
import type { Vec3 } from '../look';
import type { Witness } from '../model';
import { PART_ORDER, WITNESS_PARTS } from '../witness-parts';
import type { Bounds } from './walk-constants';

export interface Point {
  x: number;
  z: number;
}

export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const BISECTIONS = 40;

export function aabbFromHitBox(hitBox: { center: Vec3; size: Vec3 }): Box {
  const [cx, , cz] = hitBox.center;
  const [sx, , sz] = hitBox.size;
  return { minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2 };
}

/** The seven hit boxes of requirement 3.2, in the floor plane. */
export const WALK_BOXES: Record<Witness, Box> = Object.fromEntries(
  PART_ORDER.map((w) => [w, aabbFromHitBox(WITNESS_PARTS[w].hitBox)]),
) as Record<Witness, Box>;

export const WALK_OBSTACLES: readonly Box[] = PART_ORDER.map((w) => WALK_BOXES[w]);

/** Distance in the floor plane from a point to a box (zero inside it). */
export function boxDistance(p: Point, b: Box): number {
  const dx = Math.max(b.minX - p.x, 0, p.x - b.maxX);
  const dz = Math.max(b.minZ - p.z, 0, p.z - b.maxZ);
  return Math.hypot(dx, dz);
}

/** True when a circle at `p` is inside the bounds shrunk by `radius` and clear of every box expanded by it. */
export function isClear(p: Point, radius: number, obstacles: readonly Box[], bounds: Bounds): boolean {
  if (p.x < bounds.minX + radius || p.x > bounds.maxX - radius) return false;
  if (p.z < bounds.minZ + radius || p.z > bounds.maxZ - radius) return false;
  for (const o of obstacles) {
    if (p.x > o.minX - radius && p.x < o.maxX + radius && p.z > o.minZ - radius && p.z < o.maxZ + radius) {
      return false;
    }
  }
  return true;
}

/** The furthest value from `a` toward `b` that `ok` accepts, assuming `ok` holds at `a`. */
function furthest(a: number, b: number, ok: (t: number) => boolean): number {
  if (ok(b)) return b;
  let lo = a;
  let hi = b;
  for (let i = 0; i < BISECTIONS; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function resolveMove(
  from: Point,
  to: Point,
  radius: number,
  obstacles: readonly Box[],
  bounds: Bounds,
): Point {
  const x = furthest(from.x, to.x, (t) => isClear({ x: t, z: from.z }, radius, obstacles, bounds));
  const z = furthest(from.z, to.z, (t) => isClear({ x, z: t }, radius, obstacles, bounds));
  return { x, z };
}
