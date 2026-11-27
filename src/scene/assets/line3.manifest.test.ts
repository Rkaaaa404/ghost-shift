import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { readGlbJson } from '../test-support/glb-json';
import { loadLine3FromDisk, readGlbBytes, readManifest } from '../test-support/line3-disk';
import { groupBounds, triangleCount } from '../test-support/line3-stats';
import { WITNESS_PARTS, PART_ORDER } from '../witness-parts';
import { GEOMETRY_GROUPS, WITNESS_GROUPS, type GeometryGroup } from './groups';

/** Tolerance for comparing manifest numbers with the GLB (metres, triangles are exact). */
const TOL = 0.001;
const TOTAL_TRIANGLE_LIMIT = 8000;
const BYTE_LIMIT = 1_500_000;
/** Share of a witness's union volume its hit box must cover. */
const MIN_HIT_SHARE = 0.6;

type Vec3 = readonly [number, number, number];
type Range = readonly [number, number];

/** Layout_Envelope table (design.md, Layout_Envelope): min and max per axis, copied here. */
const ENVELOPE: Record<GeometryGroup, { x: Range; y: Range; z: Range }> = {
  floor: { x: [-8.6, 8.6], y: [-0.3, 0.05], z: [-7.6, 5.1] },
  walls: { x: [-8.6, 8.6], y: [0, 6.2], z: [-7.6, 5.1] },
  ceiling: { x: [-8.6, 8.6], y: [4.1, 6.2], z: [-7.6, 5.1] },
  tubes: { x: [-3.0, 2.5], y: [4.0, 4.4], z: [-0.4, 0.4] },
  conveyor: { x: [-4.3, 2.4], y: [0, 1.3], z: [-1.0, 0.9] },
  belt: { x: [-4.1, 2.1], y: [0.75, 0.95], z: [-0.4, 0.6] },
  encoder: { x: [-3.9, -3.5], y: [0.65, 1.0], z: [0.45, 0.7] },
  motor: { x: [1.55, 2.45], y: [0.4, 1.45], z: [-2.1, -0.9] },
  bearing: { x: [1.7, 2.3], y: [0.55, 1.15], z: [-0.9, -0.4] },
  drive: { x: [2.7, 3.5], y: [0, 1.55], z: [-1.7, -1.1] },
  booth: { x: [3.3, 7.3], y: [0, 3.0], z: [-6.2, -2.8] },
  plc: { x: [3.7, 4.7], y: [0.1, 1.95], z: [-5.95, -5.2] },
  desk: { x: [4.5, 6.3], y: [0.1, 0.85], z: [-4.4, -3.5] },
  clipboard: { x: [5.1, 5.7], y: [0.78, 1.35], z: [-4.15, -3.75] },
  clipboardInk: { x: [5.2, 5.6], y: [0.885, 1.2], z: [-3.9, -3.8] },
  wallNote: { x: [3.55, 4.05], y: [1.3, 1.9], z: [-3.02, -2.93] },
  noteInk: { x: [3.6, 4.0], y: [1.4, 1.8], z: [-2.99, -2.93] },
  beaconLamp: { x: [5.03, 5.37], y: [2.65, 2.95], z: [-4.67, -4.33] },
  beaconCones: { x: [2.2, 8.2], y: [2.15, 3.45], z: [-5.15, -3.85] },
};

/** Requirement 2.3: pivots for the three groups that rotate or sit off the shed origin. */
const PIVOTS: Partial<Record<GeometryGroup, Vec3>> = {
  encoder: [-3.7, 0.83, 0.58],
  beaconLamp: [5.2, 2.8, -4.5],
  beaconCones: [5.2, 2.8, -4.5],
};

const ORIGIN: Vec3 = [0, 0, 0];

const manifest = readManifest();
const parts = await loadLine3FromDisk();
const glbNames = (readGlbJson(readGlbBytes()).nodes as { name: string }[]).map((n) => n.name);

function near(actual: number, expected: number): boolean {
  return Math.abs(actual - expected) <= TOL;
}

function expectVec3Near(actual: readonly number[], expected: readonly number[], label: string): void {
  expect(actual.length, label).toBe(3);
  for (let i = 0; i < 3; i += 1) {
    expect(near(actual[i] ?? NaN, expected[i] ?? NaN), `${label}[${i}] ${actual[i]} vs ${expected[i]}`).toBe(true);
  }
}

function volume(box: Box3): number {
  const s = box.getSize(new Vector3());
  return s.x * s.y * s.z;
}

describe('line3 manifest contract (S10)', () => {
  it('names the same 19 groups in the manifest, the GLB and GEOMETRY_GROUPS', () => {
    const expected = [...GEOMETRY_GROUPS].sort();
    expect(Object.keys(manifest.groups).sort()).toEqual(expected);
    expect(Object.keys(parts).sort()).toEqual(expected);
    expect([...glbNames].sort()).toEqual(expected);
    expect(manifest.totals.groups).toBe(GEOMETRY_GROUPS.length);
  });

  it('matches each group triangle count to the GLB and keeps it within budget', () => {
    for (const name of GEOMETRY_GROUPS) {
      const entry = manifest.groups[name];
      expect(entry, name).toBeDefined();
      expect(triangleCount(parts[name].geometry), name).toBe(entry?.triangles);
      expect(entry?.triangles, name).toBeLessThanOrEqual(entry?.budget ?? 0);
    }
  });

  it('keeps the total at or under 8,000 triangles and equal to the manifest total', () => {
    const total = GEOMETRY_GROUPS.reduce((sum, name) => sum + triangleCount(parts[name].geometry), 0);
    expect(total).toBeLessThanOrEqual(TOTAL_TRIANGLE_LIMIT);
    expect(total).toBe(manifest.totals.triangles);
  });

  it('keeps the file under 1.5 MB and equal to the manifest byte count', () => {
    const bytes = readGlbBytes().byteLength;
    expect(bytes).toBeLessThanOrEqual(BYTE_LIMIT);
    expect(bytes).toBe(manifest.glb.bytes);
  });

  it('matches the manifest origins and bounds to the GLB within 0.001 m', () => {
    for (const name of GEOMETRY_GROUPS) {
      const entry = manifest.groups[name];
      expect(entry, name).toBeDefined();
      if (entry === undefined) continue;
      expectVec3Near(entry.origin, parts[name].origin, `${name} origin`);

      const box = groupBounds(parts, [name]);
      expectVec3Near(entry.bounds.min, box.min.toArray(), `${name} min`);
      expectVec3Near(entry.bounds.max, box.max.toArray(), `${name} max`);
    }
  });

  it('keeps every group inside its Layout_Envelope', () => {
    for (const name of GEOMETRY_GROUPS) {
      const box = groupBounds(parts, [name]);
      const env = ENVELOPE[name];
      const label = `${name} envelope`;
      expect(box.min.x, label).toBeGreaterThanOrEqual(env.x[0] - TOL);
      expect(box.max.x, label).toBeLessThanOrEqual(env.x[1] + TOL);
      expect(box.min.y, label).toBeGreaterThanOrEqual(env.y[0] - TOL);
      expect(box.max.y, label).toBeLessThanOrEqual(env.y[1] + TOL);
      expect(box.min.z, label).toBeGreaterThanOrEqual(env.z[0] - TOL);
      expect(box.max.z, label).toBeLessThanOrEqual(env.z[1] + TOL);
    }
  });

  it('puts the pivot origins of requirement 2.3 on encoder, beaconLamp and beaconCones', () => {
    for (const name of GEOMETRY_GROUPS) {
      const expected = PIVOTS[name] ?? ORIGIN;
      expectVec3Near(parts[name].origin, expected, `${name} origin`);
    }
  });

  it('lets each witness hit box meet its machine: intersects, contains the centre, covers at least 60% of the volume', () => {
    for (const witness of PART_ORDER) {
      const { center, size } = WITNESS_PARTS[witness].hitBox;
      const hit = new Box3(
        new Vector3(center[0] - size[0] / 2, center[1] - size[1] / 2, center[2] - size[2] / 2),
        new Vector3(center[0] + size[0] / 2, center[1] + size[1] / 2, center[2] + size[2] / 2),
      );
      const union = groupBounds(parts, WITNESS_GROUPS[witness]);
      const label = `${witness} hit box`;

      expect(hit.intersectsBox(union), `${label} intersects`).toBe(true);
      expect(hit.containsPoint(union.getCenter(new Vector3())), `${label} contains centre`).toBe(true);

      const overlap = union.clone().intersect(hit);
      const shared = overlap.isEmpty() ? 0 : volume(overlap);
      expect(shared / volume(union), `${label} volume share`).toBeGreaterThanOrEqual(MIN_HIT_SHARE);
    }
  });
});
