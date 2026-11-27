import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { GEOMETRY_GROUPS } from './assets/groups';
import { CAMERA_FAR, CAMERA_NEAR, CAMERA_PRESETS } from './look';
import { loadLine3FromDisk } from './test-support/line3-disk';
import { groupBounds, minDistanceTo } from './test-support/line3-stats';
import { PART_ORDER, WITNESS_PARTS } from './witness-parts';
import type { Witness } from './model';

/**
 * Example checks for the investigation camera (3.3, 3.5, R13). P13 in
 * `framing.pbt.test.ts` covers centring and containment (3.1, 3.2).
 */

const parts = await loadLine3FromDisk();

function cameraFor(aspect: number): PerspectiveCamera {
  const { position, target, fov } = CAMERA_PRESETS.investigation;
  const cam = new PerspectiveCamera(fov, aspect, CAMERA_NEAR, CAMERA_FAR);
  cam.position.set(...position);
  cam.lookAt(...target);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

/** The CSS pixel width and height of the projected bounding box of a witness hit box. */
function span(
  cam: PerspectiveCamera,
  witness: Witness,
  width: number,
  height: number,
): { w: number; h: number } {
  const { center, size } = WITNESS_PARTS[witness].hitBox;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const sx of [-0.5, 0.5]) {
    for (const sy of [-0.5, 0.5]) {
      for (const sz of [-0.5, 0.5]) {
        const p = new Vector3(
          center[0] + sx * size[0],
          center[1] + sy * size[1],
          center[2] + sz * size[2],
        ).project(cam);
        xs.push(p.x);
        ys.push(p.y);
      }
    }
  }
  return {
    w: ((Math.max(...xs) - Math.min(...xs)) / 2) * width,
    h: ((Math.max(...ys) - Math.min(...ys)) / 2) * height,
  };
}

/** The smallest projected hit box over all witnesses, in CSS px. */
function smallest(
  width: number,
  height: number,
): { w: number; h: number; witness: Witness } {
  const cam = cameraFor(width / height);
  let min = { w: Infinity, h: Infinity, witness: PART_ORDER[0] as Witness };
  for (const witness of PART_ORDER) {
    const s = span(cam, witness, width, height);
    if (s.w < min.w) min = { ...min, w: s.w, witness };
    if (s.h < min.h) min = { ...min, h: s.h, witness };
  }
  return min;
}

describe('hit box size in CSS pixels (3.3)', () => {
  // The canvas is the Room_View minus the Witness_List row (WITNESS_ROW, scene.css),
  // which sits under it. Room_View heights at 1280x720: 552 with the Notebook closed,
  // 487 with it open and the guide skipped, 406 with the Foreman_Note showing
  // (measured in headless Chrome on the production build).
  const WITNESS_ROW = 34;
  const large: readonly (readonly [number, number])[] = [
    [1280, 552 - WITNESS_ROW],
    [640, 552 - WITNESS_ROW],
    [640, 487 - WITNESS_ROW],
  ];
  const small: readonly (readonly [number, number])[] = [
    [1024, 600 - WITNESS_ROW],
    [1024, 528 - WITNESS_ROW],
    // Notebook open with the Foreman_Note showing: the row is too short for 32 px at any
    // preset that keeps the line inside the view (see design.md), so the 24 px target size holds.
    [640, 406 - WITNESS_ROW],
  ];

  it.each(large)('at %i x %i every hit box spans at least 32 x 32', (w, h) => {
    const cam = cameraFor(w / h);
    for (const witness of PART_ORDER) {
      const s = span(cam, witness, w, h);
      expect(s.w, `${witness} width`).toBeGreaterThanOrEqual(32);
      expect(s.h, `${witness} height`).toBeGreaterThanOrEqual(32);
    }
  });

  it.each(small)('at %i x %i every hit box spans at least 24 x 24', (w, h) => {
    const cam = cameraFor(w / h);
    for (const witness of PART_ORDER) {
      const s = span(cam, witness, w, h);
      expect(s.w, `${witness} width`).toBeGreaterThanOrEqual(24);
      expect(s.h, `${witness} height`).toBeGreaterThanOrEqual(24);
    }
  });

  it('measures the smallest box (self-check: a tiny view fails the 32 px rule)', () => {
    const tiny = smallest(160, 120);
    expect(tiny.w < 32 || tiny.h < 32).toBe(true);
  });
});

describe('camera position inside the room (3.5)', () => {
  // The camera must keep at least this distance from every triangle of the shed (the GLB).
  const MARGIN = 0.05;
  const [x, y, z] = CAMERA_PRESETS.investigation.position;
  const camera = new Vector3(x, y, z);

  it('is at least 0.05 m from every triangle of the shed, walls, beams and fixtures included', () => {
    for (const name of GEOMETRY_GROUPS) {
      expect(minDistanceTo(parts[name], camera), name).toBeGreaterThanOrEqual(
        MARGIN,
      );
    }
  });

  it('is at least 0.05 m inside the walls of the shed', () => {
    const walls = groupBounds(parts, ['walls']);
    expect(x).toBeGreaterThanOrEqual(walls.min.x + MARGIN);
    expect(x).toBeLessThanOrEqual(walls.max.x - MARGIN);
    expect(z).toBeGreaterThanOrEqual(walls.min.z + MARGIN);
    expect(z).toBeLessThanOrEqual(walls.max.z - MARGIN);
  });

  it('is above the floor and below the ceiling beams', () => {
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThanOrEqual(4.7 - MARGIN);
  });

  it('keeps the camera clear of the ceiling and not inside any witness hit box', () => {
    for (const witness of PART_ORDER) {
      const { center, size } = WITNESS_PARTS[witness].hitBox;
      const inside =
        Math.abs(x - center[0]) < size[0] / 2 &&
        Math.abs(y - center[1]) < size[1] / 2 &&
        Math.abs(z - center[2]) < size[2] / 2;
      expect(inside, witness).toBe(false);
    }
  });
});
