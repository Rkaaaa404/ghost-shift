import { Box3, BoxGeometry, BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Line3Part } from '../assets/line3';
import { loadLine3FromDisk, readManifest } from './line3-disk';
import {
  albedoStats,
  intersectsBox,
  minDistanceTo,
  surfaceArea,
  triangleCount,
} from './line3-stats';

function whiteUnitBox(): BufferGeometry {
  const geometry = new BoxGeometry(1, 1, 1);
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new Float32BufferAttribute(new Array(count * 3).fill(1), 3));
  return geometry;
}

const UNIT_BOX_AT_ORIGIN = new Box3(new Vector3(-0.5, -0.5, -0.5), new Vector3(0.5, 0.5, 0.5));

describe('line3-stats on known geometry', () => {
  it('counts 12 triangles, area 6 and albedo (1, 1) for a white unit box', () => {
    const box = whiteUnitBox();
    expect(triangleCount(box)).toBe(12);
    expect(surfaceArea(box)).toBeCloseTo(6, 6);
    const stats = albedoStats(box);
    expect(stats.mean).toBeCloseTo(1, 6);
    expect(stats.max).toBeCloseTo(1, 6);
  });

  it('reports a triangle that crosses a box even when no corner lies inside it (S9)', () => {
    // A flat triangle in y = 0 whose corners are all outside the box at the origin, but whose
    // interior passes through it.
    const corners = [
      new Vector3(-2, 0, -2),
      new Vector3(2, 0, -2),
      new Vector3(0, 0, 2),
    ];
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      'position',
      new Float32BufferAttribute(corners.flatMap((v) => [v.x, v.y, v.z]), 3),
    );
    const part: Line3Part = { geometry, origin: [0, 0, 0] };

    for (const corner of corners) expect(UNIT_BOX_AT_ORIGIN.containsPoint(corner)).toBe(false);
    expect(intersectsBox(part, UNIT_BOX_AT_ORIGIN)).toBe(true);

    const far = new Box3(new Vector3(9, -0.5, -0.5), new Vector3(10, 0.5, 0.5));
    expect(intersectsBox(part, far)).toBe(false);
  });

  it('measures 0.5 from (0, 1, 0) to a unit box centred at the origin', () => {
    const part: Line3Part = { geometry: whiteUnitBox(), origin: [0, 0, 0] };
    expect(minDistanceTo(part, new Vector3(0, 1, 0))).toBeCloseTo(0.5, 6);
  });
});

describe('line3-stats against the committed file', () => {
  it('sums to the manifest triangle total', async () => {
    const parts = await loadLine3FromDisk();
    const total = Object.values(parts).reduce((sum, p) => sum + triangleCount(p.geometry), 0);
    expect(total).toBe(readManifest().totals.triangles);
  });
});
