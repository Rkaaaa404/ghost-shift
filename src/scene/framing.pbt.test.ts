import fc from 'fast-check';
import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA_FAR, CAMERA_NEAR, CAMERA_PRESETS } from './look';
import { PART_ORDER, WITNESS_PARTS } from './witness-parts';

/**
 * P13: framing over aspect ratios (3.1, 3.2, R13). The investigation camera
 * must centre the union of the witness hit boxes and keep every box inside the
 * view, whatever the width and height of the room view.
 */

const NUM_RUNS = 200;

/** The aspect ratios of the examples in the design. */
const EXAMPLE_ASPECTS: readonly number[] = [
  1,
  640 / 552,
  640 / 480,
  640 / 456,
  4 / 3,
  16 / 10,
  16 / 9,
  1024 / 600,
  1280 / 552,
  // The canvas sizes once the Witness_List row (34 px) sits under it.
  640 / 453,
  640 / 372,
  1280 / 518,
  21 / 9,
];

function cameraFor(aspect: number): PerspectiveCamera {
  const { position, target, fov } = CAMERA_PRESETS.investigation;
  const cam = new PerspectiveCamera(fov, aspect, CAMERA_NEAR, CAMERA_FAR);
  cam.position.set(...position);
  cam.lookAt(...target);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

/** NDC coordinates of the eight corners of every hit box. */
function corners(cam: PerspectiveCamera): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (const witness of PART_ORDER) {
    const { center, size } = WITNESS_PARTS[witness].hitBox;
    for (const sx of [-0.5, 0.5]) {
      for (const sy of [-0.5, 0.5]) {
        for (const sz of [-0.5, 0.5]) {
          const p = new Vector3(
            center[0] + sx * size[0],
            center[1] + sy * size[1],
            center[2] + sz * size[2],
          ).project(cam);
          out.push({ x: p.x, y: p.y });
        }
      }
    }
  }
  return out;
}

function expectFramed(aspect: number): void {
  const pts = corners(cameraFor(aspect));
  const xs = pts.map((p) => p.x);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  // NDC spans 2 units across the view width, so the offset as a share of the width is x / 2.
  const centreOffset = Math.abs((minX + maxX) / 2) / 2;
  expect(centreOffset, `centre offset at aspect ${aspect}`).toBeLessThanOrEqual(
    0.05,
  );
  for (const p of pts) {
    expect(Math.abs(p.x), `|x| at aspect ${aspect}`).toBeLessThanOrEqual(1);
    expect(Math.abs(p.y), `|y| at aspect ${aspect}`).toBeLessThanOrEqual(1);
  }
}

describe('P13: framing over aspect ratios', () => {
  it('projects all eight corners of every hit box (self-check)', () => {
    expect(corners(cameraFor(16 / 9))).toHaveLength(PART_ORDER.length * 8);
  });

  it('centres the hit boxes and keeps them in view for the design examples', () => {
    for (const aspect of EXAMPLE_ASPECTS) expectFramed(aspect);
  });

  it('centres the hit boxes and keeps them in view for every aspect in [1, 21/9]', () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 21 / 9, noNaN: true }), (aspect) => {
        expectFramed(aspect);
      }),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);

  it('would fail for the old camera, so the check can fail (self-check)', () => {
    const old = new PerspectiveCamera(50, 16 / 9, CAMERA_NEAR, CAMERA_FAR);
    old.position.set(-1.2, 3.4, 6.2);
    old.lookAt(1.2, 1.0, -1.8);
    old.updateMatrixWorld(true);
    old.updateProjectionMatrix();
    const xs = corners(old).map((p) => p.x);
    const offset = Math.abs((Math.min(...xs) + Math.max(...xs)) / 2) / 2;
    // The old pose was framed for a panel, not for the full screen.
    expect(offset > 0.05 || xs.some((x) => Math.abs(x) > 1)).toBe(true);
  });
});
