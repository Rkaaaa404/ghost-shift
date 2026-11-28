import type { Witness } from '../sim';
import { CAMERA_PRESETS, type CameraPose, type Vec3 } from './look';
import { WITNESS_PARTS } from './witness-parts';

/**
 * Marker placement by projection (gameplay-clarity D3). Pure: no `three`, no
 * React, no DOM. `projectPoint` builds the same view basis as `Matrix4.lookAt`
 * with up (0, 1, 0), and the same perspective divide as the camera's projection
 * matrix, so `projection.test.ts` can compare it with `three` directly.
 */

export interface Projected {
  /** Camera-space x and y of the point, in world units. */
  x: number;
  y: number;
  /** Normalised device coordinates in [-1, 1] when the point is inside the view. */
  ndcX: number;
  ndcY: number;
  /** Distance in front of the camera (the negated camera-space z). */
  depth: number;
}

const UP: Vec3 = [0, 1, 0];

/** Keeps a marker inside the box so it stays clickable at the edges. */
const MIN_PERCENT = 2;
const MAX_PERCENT = 98;

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize(v: Vec3): Vec3 {
  const n = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / n, v[1] / n, v[2] / n];
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

/** Projects a world point through a camera pose, at a width-over-height `aspect`. */
export function projectPoint(
  point: Vec3,
  pose: CameraPose,
  aspect: number,
): Projected {
  const z = normalize(sub(pose.position, pose.target));
  const x = normalize(cross(UP, z));
  const y = cross(z, x);
  const rel = sub(point, pose.position);
  const depth = -dot(rel, z);
  const halfTan = Math.tan((pose.fov * Math.PI) / 360);
  return {
    x: dot(rel, x),
    y: dot(rel, y),
    ndcX: dot(rel, x) / (depth * halfTan * aspect),
    ndcY: dot(rel, y) / (depth * halfTan),
    depth,
  };
}

/**
 * Where a witness marker sits in the Witness_List box, in percent of its
 * width (`left`) and height (`top`), clamped to 2..98.
 */
export function markerPercent(
  witness: Witness,
  aspect: number,
): { left: number; top: number } {
  const p = projectPoint(
    WITNESS_PARTS[witness].markerAt,
    CAMERA_PRESETS.investigation,
    aspect,
  );
  return {
    left: clamp(((p.ndcX + 1) / 2) * 100, MIN_PERCENT, MAX_PERCENT),
    top: clamp(((1 - p.ndcY) / 2) * 100, MIN_PERCENT, MAX_PERCENT),
  };
}
