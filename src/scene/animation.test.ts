import { describe, expect, it } from 'vitest';
import {
  advanceBelt,
  beaconAngle,
  beaconLampLevel,
  cameraPose,
  flickerFactor,
  sampleFrame,
  shakeOffset,
} from './animation';
import { DRIFT_M } from './constants';
import { CAMERA_PRESETS } from './look';
import { toVisualParams } from './mapping';
import { makeModel } from './test-support/models';

describe('flickerFactor', () => {
  it('dips only in [2000, 2120) and [5500, 5620) of each loop, to 0.82', () => {
    for (let loop = 0; loop < 3; loop += 1) {
      for (let t = 0; t < 7000; t += 10) {
        const inDip = (t >= 2000 && t < 2120) || (t >= 5500 && t < 5620);
        const f = flickerFactor(loop * 7000 + t, 0.18);
        expect(f, `t=${t} loop=${loop}`).toBeCloseTo(inDip ? 0.82 : 1, 12);
      }
    }
  });

  it('is exactly 1 at depth 0', () => {
    for (let a = 0; a < 14_000; a += 7) expect(flickerFactor(a, 0)).toBe(1);
  });
});

describe('beacon', () => {
  it('keeps the lit lamp level in [0.85, 1.0]', () => {
    for (let a = 0; a < 6000; a += 5) {
      const l = beaconLampLevel(a, 1);
      expect(l).toBeGreaterThanOrEqual(0.85 - 1e-12);
      expect(l).toBeLessThanOrEqual(1 + 1e-12);
    }
    expect(beaconLampLevel(0, 1)).toBe(1);
    expect(beaconLampLevel(1000, 1)).toBeCloseTo(0.85, 12);
  });

  it('turns once per 2000 ms', () => {
    expect(beaconAngle(0)).toBe(0);
    expect(beaconAngle(1000)).toBeCloseTo(Math.PI, 12);
    expect(beaconAngle(2000)).toBe(0);
    expect(beaconAngle(2500)).toBeCloseTo(beaconAngle(500), 12);
  });
});

describe('shakeOffset', () => {
  it('returns integer components within +-2 and (0, 0) for 0 px', () => {
    for (let a = 0; a < 5000; a += 3) {
      const s = shakeOffset(a, 2);
      for (const c of [s.x, s.y]) {
        expect(Number.isInteger(c)).toBe(true);
        expect(Math.abs(c)).toBeLessThanOrEqual(2);
      }
      expect(shakeOffset(a, 0)).toEqual({ x: 0, y: 0 });
      expect(Object.is(shakeOffset(a, 0).x, -0)).toBe(false);
    }
  });

  it('uses every offset from -2 to 2 at 2 px over time', () => {
    const seen = new Set<number>();
    for (let a = 0; a < 20_000; a += 2) seen.add(shakeOffset(a, 2).x);
    expect([...seen].sort((p, q) => p - q)).toEqual([-2, -1, 0, 1, 2]);
  });
});

describe('advanceBelt', () => {
  it('caps dt at 0.1 s and stays in [0, 1)', () => {
    expect(advanceBelt(0, 2, 5)).toBeCloseTo(0.2, 12);
    expect(advanceBelt(0, 2, 0.05)).toBeCloseTo(0.1, 12);
    expect(advanceBelt(0.95, 3, 0.1)).toBeCloseTo(0.25, 12);
    for (let i = 0; i < 100; i += 1) {
      const v = advanceBelt(i / 100, 3, 0.1);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('does not run backward for a negative dt', () => {
    expect(advanceBelt(0.4, 2, -1)).toBe(0.4);
  });
});

describe('cameraPose', () => {
  it('returns the preset when there is no move and no drift', () => {
    for (const name of ['investigation', 'cold-open'] as const) {
      const pose = cameraPose(name, 0, 0, null);
      expect(pose.position).toEqual(CAMERA_PRESETS[name].position);
      expect(pose.target).toEqual(CAMERA_PRESETS[name].target);
      expect(pose.fov).toBe(CAMERA_PRESETS[name].fov);
    }
  });

  it('starts a move at the old pose and ends at the new preset', () => {
    const from = cameraPose('cold-open', 0, 0, null);
    const move = { from, startMs: 1000 };
    expect(cameraPose('investigation', 1000, 0, move)).toEqual(from);
    const end = cameraPose('investigation', 1800, 0, move);
    expect(end.position[0]).toBeCloseTo(
      CAMERA_PRESETS.investigation.position[0],
      12,
    );
    expect(end.fov).toBeCloseTo(CAMERA_PRESETS.investigation.fov, 12);
    const mid = cameraPose('investigation', 1400, 0, move);
    expect(mid.fov).toBeCloseTo(
      (from.fov + CAMERA_PRESETS.investigation.fov) / 2,
      9,
    );
  });

  it('adds at most DRIFT_M of drift', () => {
    for (let a = 0; a < 40_000; a += 250) {
      const dx =
        cameraPose('cold-open', a, DRIFT_M, null).position[0] -
        CAMERA_PRESETS['cold-open'].position[0];
      expect(Math.abs(dx)).toBeLessThanOrEqual(DRIFT_M + 1e-12);
    }
  });
});

describe('sampleFrame', () => {
  it('holds the lamp still and level when the beacon is not turning', () => {
    const f = sampleFrame(toVisualParams(makeModel()), 1234, 0.3);
    expect(f.beaconAngle).toBe(0);
    expect(f.lampSweep).toBe(1);
    expect(f.beltPhase).toBe(0.3);
  });
});

describe('cold-open drift (15.3)', () => {
  const coldParams = toVisualParams(makeModel({ phase: 'cold-open' }));
  const x = (a: number, driftM: number) =>
    cameraPose('cold-open', a, driftM, null).position[0];

  it('moves the camera at most 0.5 m over any 10 s window', () => {
    expect(coldParams.driftM).toBe(DRIFT_M);
    for (let start = 0; start < 60_000; start += 137) {
      let lo = Infinity;
      let hi = -Infinity;
      for (let dt = 0; dt <= 10_000; dt += 50) {
        const v = x(start + dt, coldParams.driftM);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      expect(hi - lo, `start=${start}`).toBeLessThanOrEqual(0.5 + 1e-9);
    }
  });

  it('is zero under Reduced_Motion', () => {
    const p = toVisualParams(
      makeModel({ phase: 'cold-open', reducedMotion: true }),
    );
    expect(p.driftM).toBe(0);
    for (let a = 0; a < 40_000; a += 500) {
      expect(x(a, p.driftM)).toBe(CAMERA_PRESETS['cold-open'].position[0]);
    }
  });

  it('is zero outside the cold-open preset', () => {
    const p = toVisualParams(makeModel({ phase: 'investigation' }));
    expect(p.camera).toBe('investigation');
    expect(p.driftM).toBe(0);
    for (let a = 0; a < 40_000; a += 500) {
      expect(cameraPose(p.camera, a, p.driftM, null).position).toEqual(
        CAMERA_PRESETS.investigation.position,
      );
    }
  });

  it('adds no shake', () => {
    expect(coldParams.shakePx).toBe(0);
    for (let a = 0; a < 20_000; a += 7) {
      expect(sampleFrame(coldParams, a, 0).shake).toEqual({ x: 0, y: 0 });
    }
  });

  it('moves only along x, so the view target and fov stay on the preset', () => {
    for (let a = 0; a < 20_000; a += 333) {
      const pose = cameraPose('cold-open', a, coldParams.driftM, null);
      expect(pose.position[1]).toBe(CAMERA_PRESETS['cold-open'].position[1]);
      expect(pose.position[2]).toBe(CAMERA_PRESETS['cold-open'].position[2]);
      expect(pose.target).toEqual(CAMERA_PRESETS['cold-open'].target);
      expect(pose.fov).toBe(CAMERA_PRESETS['cold-open'].fov);
    }
  });
});
