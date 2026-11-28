import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Witness } from '../sim';
import { CAMERA_FAR, CAMERA_NEAR, CAMERA_PRESETS } from './look';
import { markerPercent, projectPoint } from './projection';
import { WITNESS_PARTS } from './witness-parts';

const WITNESSES = Object.keys(WITNESS_PARTS) as Witness[];
const POSE = CAMERA_PRESETS.investigation;
const MARKER_SIZE = 24;

/** Room_View sizes of the framing assumption A1, in CSS pixels. */
const SIZES: readonly (readonly [number, number])[] = [
  [1280, 552],
  [1024, 600],
  [640, 552],
  [640, 480],
];

const ASPECTS = Array.from({ length: 51 }, (_, k) =>
  Number((0.5 + k * 0.05).toFixed(2)),
);

function threeCamera(aspect: number): PerspectiveCamera {
  const camera = new PerspectiveCamera(
    POSE.fov,
    aspect,
    CAMERA_NEAR,
    CAMERA_FAR,
  );
  camera.position.set(...POSE.position);
  camera.lookAt(new Vector3(...POSE.target));
  camera.updateMatrixWorld();
  return camera;
}

/** Centre of each marker in pixels, for a box of the given size. */
function centres(w: number, h: number): { w: Witness; x: number; y: number }[] {
  return WITNESSES.map((witness) => {
    const p = markerPercent(witness, w / h);
    return { w: witness, x: (p.left / 100) * w, y: (p.top / 100) * h };
  });
}

describe('projectPoint (design A2, A3)', () => {
  it('matches three.js PerspectiveCamera within 1e-9 for every marker and aspect', () => {
    for (const aspect of ASPECTS) {
      const camera = threeCamera(aspect);
      for (const witness of WITNESSES) {
        const point = WITNESS_PARTS[witness].markerAt;
        const expected = new Vector3(...point).project(camera);
        const got = projectPoint(point, POSE, aspect);
        expect(Math.abs(got.ndcX - expected.x), `${witness} x at ${aspect}`)
          .toBeLessThan(1e-9);
        expect(Math.abs(got.ndcY - expected.y), `${witness} y at ${aspect}`)
          .toBeLessThan(1e-9);
      }
    }
  });

  it('fails the same comparison when the aspect is wrong', () => {
    const camera = threeCamera(1.5);
    const point = WITNESS_PARTS.stator.markerAt;
    const expected = new Vector3(...point).project(camera);
    const wrong = projectPoint(point, POSE, 3.0);
    expect(Math.abs(wrong.ndcX - expected.x)).toBeGreaterThan(1e-9);
  });
});

describe('markerPercent (D3, A3)', () => {
  it('keeps every marker within 2..98 percent for every aspect in range', () => {
    for (const aspect of ASPECTS) {
      for (const witness of WITNESSES) {
        const { left, top } = markerPercent(witness, aspect);
        expect(left, `${witness} left at ${aspect}`).toBeGreaterThanOrEqual(2);
        expect(left, `${witness} left at ${aspect}`).toBeLessThanOrEqual(98);
        expect(top, `${witness} top at ${aspect}`).toBeGreaterThanOrEqual(2);
        expect(top, `${witness} top at ${aspect}`).toBeLessThanOrEqual(98);
      }
    }
  });

  it('keeps every pair of markers at least 24 px apart at the Room_View sizes', () => {
    for (const [w, h] of SIZES) {
      const pts = centres(w, h);
      let min = Infinity;
      let pair = '';
      for (let i = 0; i < pts.length; i += 1) {
        for (let j = i + 1; j < pts.length; j += 1) {
          const a = pts[i];
          const b = pts[j];
          if (a === undefined || b === undefined) continue;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < min) {
            min = d;
            pair = `${a.w} / ${b.w}`;
          }
        }
      }
      expect(
        min,
        `${w}x${h}: closest pair ${pair} at ${min.toFixed(1)} px`,
      ).toBeGreaterThanOrEqual(MARKER_SIZE);
    }
  });
});
