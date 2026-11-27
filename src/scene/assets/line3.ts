import { BufferAttribute, Mesh } from 'three';
import type { BufferGeometry, Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Vec3 } from '../look';
import { GEOMETRY_GROUPS, VERTEX_COLOR_GROUPS, type GeometryGroup } from './groups';
import { readGlb } from './read-glb';

export const LINE3_URL = `${import.meta.env.BASE_URL}models/line3.glb`;

export interface Line3Part {
  geometry: BufferGeometry;
  /** World position of the group's origin (the mesh position, which is the rotation pivot). */
  origin: Vec3;
}

export type Line3Parts = Record<GeometryGroup, Line3Part>;

/** Tolerance for the identity rotation and unit scale a shipped node must keep. */
const EPSILON = 1e-6;

const GROUP_SET: ReadonlySet<string> = new Set(GEOMETRY_GROUPS);
const COLOUR_GROUPS: ReadonlySet<string> = new Set(VERTEX_COLOR_GROUPS);

function fail(message: string): never {
  throw new Error(`line3.glb: ${message}`);
}

/**
 * Checks the scene graph the exporter writes (requirement 6.3) and returns one part per group.
 * Throws on any deviation, so a bad file never reaches the renderer.
 */
export function extractParts(root: Object3D): Line3Parts {
  const found: Partial<Record<GeometryGroup, Line3Part>> = {};

  for (const child of root.children) {
    const name = child.name;
    if (!(child instanceof Mesh)) fail(`"${name}" is not a mesh`);
    if (child.children.length > 0) fail(`"${name}" has child nodes`);
    if (!GROUP_SET.has(name)) fail(`unexpected mesh "${name}"`);
    const group = name as GeometryGroup;
    if (found[group] !== undefined) fail(`duplicate group "${name}"`);

    const q = child.quaternion;
    if (
      Math.abs(q.x) > EPSILON ||
      Math.abs(q.y) > EPSILON ||
      Math.abs(q.z) > EPSILON ||
      Math.abs(q.w - 1) > EPSILON
    ) {
      fail(`"${name}" has a rotation`);
    }
    const s = child.scale;
    if (
      Math.abs(s.x - 1) > EPSILON ||
      Math.abs(s.y - 1) > EPSILON ||
      Math.abs(s.z - 1) > EPSILON
    ) {
      fail(`"${name}" is not unit scale`);
    }

    const geometry = child.geometry;
    if (geometry.getAttribute('position') === undefined) fail(`"${name}" has no positions`);
    if (geometry.getAttribute('normal') === undefined) fail(`"${name}" has no normals`);
    if (COLOUR_GROUPS.has(name)) {
      const color = geometry.getAttribute('color');
      if (color === undefined) fail(`"${name}" has no vertex colours`);
      if (color.itemSize !== 3) rgbOnly(geometry, name);
    }
    if (group === 'belt' && geometry.getAttribute('uv') === undefined) {
      fail('"belt" has no UV coordinates');
    }

    const p = child.position;
    found[group] = { geometry, origin: [p.x, p.y, p.z] };
  }

  for (const name of GEOMETRY_GROUPS) {
    if (found[name] === undefined) fail(`missing group "${name}"`);
  }
  return found as Line3Parts;
}

/** The exporter writes RGBA; keep the first three channels as RGB, linear values unchanged. */
function rgbOnly(geometry: BufferGeometry, name: string): void {
  const color = geometry.getAttribute('color');
  if (color.itemSize !== 4) fail(`"${name}" colours have ${color.itemSize} components`);
  const out = new Float32Array(color.count * 3);
  for (let i = 0; i < color.count; i += 1) {
    out[i * 3] = color.getX(i);
    out[i * 3 + 1] = color.getY(i);
    out[i * 3 + 2] = color.getZ(i);
  }
  geometry.setAttribute('color', new BufferAttribute(out, 3));
}

export async function parseLine3(data: ArrayBuffer): Promise<Line3Parts> {
  return extractParts(await readGlb(data));
}

let memo: Promise<Line3Parts> | null = null;
let ready: Line3Parts | null = null;

/**
 * Loads the shed once per page. Concurrent and repeat callers share one promise. A failed load
 * clears the memo so the next call tries again.
 */
export function loadLine3(url: string = LINE3_URL): Promise<Line3Parts> {
  if (memo === null) {
    memo = new GLTFLoader()
      .loadAsync(url)
      .then((gltf) => {
        const parts = extractParts(gltf.scene);
        ready = parts;
        return parts;
      })
      .catch((error: unknown) => {
        memo = null;
        throw error;
      });
  }
  return memo;
}

/** The parts once a load has succeeded, so a remount can draw at once. */
export function peekLine3(): Line3Parts | null {
  return ready;
}
