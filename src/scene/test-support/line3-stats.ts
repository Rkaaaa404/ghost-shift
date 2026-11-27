import { Box3, Triangle, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import type { Line3Part, Line3Parts } from '../assets/line3';
import type { GeometryGroup } from '../assets/groups';

/** Linear luminance weights (Albedo_Stats in design.md; the same as resources.test.ts). */
const LUMA_R = 0.2126;
const LUMA_G = 0.7152;
const LUMA_B = 0.0722;

export interface Albedo {
  mean: number;
  max: number;
}

/** Calls visit with the three vertex indices of every triangle, indexed or not. */
function forEachTriangle(
  geometry: BufferGeometry,
  visit: (a: number, b: number, c: number) => void,
): void {
  const index = geometry.index;
  const count = index ? index.count : geometry.getAttribute('position').count;
  const at = (i: number): number => (index ? index.getX(i) : i);
  for (let t = 0; t + 2 < count; t += 3) visit(at(t), at(t + 1), at(t + 2));
}

export function triangleCount(geometry: BufferGeometry): number {
  const index = geometry.index;
  const count = index ? index.count : geometry.getAttribute('position').count;
  return Math.floor(count / 3);
}

function localVertex(geometry: BufferGeometry, i: number): Vector3 {
  const p = geometry.getAttribute('position');
  return new Vector3(p.getX(i), p.getY(i), p.getZ(i));
}

/** Every triangle of a part in world space: its geometry moved by its origin. */
export function worldTriangles(part: Line3Part): Triangle[] {
  const [ox, oy, oz] = part.origin;
  const world = (i: number): Vector3 => localVertex(part.geometry, i).add(new Vector3(ox, oy, oz));
  const out: Triangle[] = [];
  forEachTriangle(part.geometry, (a, b, c) => out.push(new Triangle(world(a), world(b), world(c))));
  return out;
}

/** Total surface area in the geometry's own units (metres for the shed). */
export function surfaceArea(geometry: BufferGeometry): number {
  let area = 0;
  forEachTriangle(geometry, (a, b, c) => {
    area += new Triangle(
      localVertex(geometry, a),
      localVertex(geometry, b),
      localVertex(geometry, c),
    ).getArea();
  });
  return area;
}

/** Union of the world-space vertex bounds of the named groups. */
export function groupBounds(parts: Line3Parts, names: readonly GeometryGroup[]): Box3 {
  const box = new Box3();
  for (const name of names) {
    const part = parts[name];
    const [ox, oy, oz] = part.origin;
    const position = part.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      box.expandByPoint(new Vector3(position.getX(i) + ox, position.getY(i) + oy, position.getZ(i) + oz));
    }
  }
  return box;
}

/**
 * Albedo_Stats: `mean` is the area-weighted average of each triangle's mean luminance, `max` the
 * largest vertex luminance. Needs a vertex colour attribute.
 */
export function albedoStats(geometry: BufferGeometry): Albedo {
  const color = geometry.getAttribute('color');
  if (color === undefined) throw new Error('albedoStats: geometry has no vertex colours');
  const luma = (i: number): number =>
    LUMA_R * color.getX(i) + LUMA_G * color.getY(i) + LUMA_B * color.getZ(i);

  let weighted = 0;
  let area = 0;
  let max = 0;
  forEachTriangle(geometry, (a, b, c) => {
    const la = luma(a);
    const lb = luma(b);
    const lc = luma(c);
    max = Math.max(max, la, lb, lc);
    const triArea = new Triangle(
      localVertex(geometry, a),
      localVertex(geometry, b),
      localVertex(geometry, c),
    ).getArea();
    weighted += triArea * ((la + lb + lc) / 3);
    area += triArea;
  });
  return { mean: area > 0 ? weighted / area : 0, max };
}

/**
 * True when any world-space triangle of the part meets the box. Vertex-only tests miss a large
 * face whose corners all lie outside the box (S9), so this uses the triangle test.
 */
export function intersectsBox(part: Line3Part, box: Box3): boolean {
  return worldTriangles(part).some((t) => box.intersectsTriangle(t));
}

/** Distance from a world-space point to the closest point on any triangle of the part. */
export function minDistanceTo(part: Line3Part, point: Vector3): number {
  const closest = new Vector3();
  let best = Infinity;
  for (const t of worldTriangles(part)) {
    t.closestPointToPoint(point, closest);
    best = Math.min(best, closest.distanceTo(point));
  }
  return best;
}
