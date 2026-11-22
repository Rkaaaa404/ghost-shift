import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA_FAR, CAMERA_NEAR, CAMERA_PRESETS } from './look';
import { PART_ORDER, WITNESS_PARTS } from './witness-parts';
import type { Witness } from './model';

/**
 * Example checks for the investigation camera (3.3, 3.5, R13). P13 in
 * `framing.pbt.test.ts` covers centring and containment (3.1, 3.2).
 */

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
  // Copied from src/scene/geometry/builders.ts: floor 16 x 12 centred at z -1
  // (so x -8..8, z -7..5); the walls stand on those edges; the ceiling beams
  // are boxes at y 4.8 with height 0.2, and the two light fixtures hang at
  // y 4.3 (height 0.12) and 4.2 (tube, height 0.05).
  const MARGIN = 0.05;
  const ROOM = { xMin: -8, xMax: 8, zMin: -7, zMax: 5, ceilingBeamBottom: 4.7 };
  /** [size, centre] of every box that hangs in the room, from builders.ts. */
  const HANGING: readonly (readonly [
    readonly [number, number, number],
    readonly [number, number, number],
  ])[] = [
    [
      [16, 0.2, 0.25],
      [0, 4.8, -2],
    ],
    [
      [16, 0.2, 0.25],
      [0, 4.8, 2],
    ],
    [
      [0.25, 0.2, 12],
      [-4, 4.8, -1],
    ],
    [
      [0.25, 0.2, 12],
      [4, 4.8, -1],
    ],
    [
      [1.4, 0.12, 0.3],
      [-2, 4.3, 0],
    ],
    [
      [1.4, 0.12, 0.3],
      [1.5, 4.3, 0],
    ],
    [
      [1.2, 0.05, 0.12],
      [-2, 4.2, 0],
    ],
    [
      [1.2, 0.05, 0.12],
      [1.5, 4.2, 0],
    ],
  ];
  const [x, y, z] = CAMERA_PRESETS.investigation.position;

  it('is at least 0.05 m inside the walls and below the ceiling beams', () => {
    expect(x).toBeLessThanOrEqual(ROOM.xMax - MARGIN);
    expect(x).toBeGreaterThanOrEqual(ROOM.xMin + MARGIN);
    expect(z).toBeLessThanOrEqual(ROOM.zMax - MARGIN);
    expect(z).toBeGreaterThanOrEqual(ROOM.zMin + MARGIN);
    expect(y).toBeLessThanOrEqual(ROOM.ceilingBeamBottom - MARGIN);
    expect(y).toBeGreaterThan(0);
  });

  it('is outside every hanging box by at least 0.05 m', () => {
    for (const [size, c] of HANGING) {
      const inside =
        Math.abs(x - c[0]) < size[0] / 2 + MARGIN &&
        Math.abs(y - c[1]) < size[1] / 2 + MARGIN &&
        Math.abs(z - c[2]) < size[2] / 2 + MARGIN;
      expect(inside, `inside box at ${c.join(',')}`).toBe(false);
    }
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
