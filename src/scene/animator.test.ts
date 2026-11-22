import { describe, expect, it } from 'vitest';
import { createAnimator, onModel, stepAnimator } from './animator';
import { CAMERA_MOVE_MS } from './constants';
import { CAMERA_PRESETS } from './look';
import { EVIDENCE_KEYS, toVisualParams } from './mapping';
import { makeModel, withRaw } from './test-support/models';

describe('animator', () => {
  it('advances the belt phase by rate x min(dt, 0.1)', () => {
    const params = toVisualParams(withRaw({ SPD: 1000 }));
    let s = onModel(createAnimator(), params, 100, 0);
    let r = stepAnimator(s, params, 0);
    expect(r.frame.sample.beltPhase).toBe(0);
    s = r.state;
    r = stepAnimator(s, params, 50);
    expect(r.frame.sample.beltPhase).toBeCloseTo(0.1, 12);
    r = stepAnimator(r.state, params, 5050);
    expect(r.frame.sample.beltPhase).toBeCloseTo(0.1 + 2 * 0.1, 12);
  });

  it('the frame evidence equals the picked params', () => {
    const params = toVisualParams(
      withRaw(
        { TMP: 900, VIB: 500 },
        { beaconOn: true, selectedWitness: 'belt' },
      ),
    );
    const s = onModel(createAnimator(), params, 100, 0);
    const { frame } = stepAnimator(s, params, 16);
    const expected = Object.fromEntries(
      EVIDENCE_KEYS.map((k) => [k, params[k]]),
    );
    expect(frame.sample.evidence).toEqual(expected);
  });

  it('busy is true only while a ramp or a move runs', () => {
    const on = toVisualParams(makeModel({ cursor: 604 }));
    const off = toVisualParams(makeModel({ cursor: 605, lightsOn: false }));
    let s = onModel(createAnimator(), on, 604, 0);
    let r = stepAnimator(s, on, 10);
    expect(r.frame.busy).toBe(false);
    s = onModel(r.state, off, 605, 5000);
    r = stepAnimator(s, off, 5010);
    expect(r.frame.busy).toBe(true);
    expect(r.frame.levels.lights).toBeLessThan(1);
    r = stepAnimator(r.state, off, 5400);
    expect(r.frame.busy).toBe(false);
    expect(r.frame.levels.lights).toBe(0);
  });

  it('moves to a new preset over 800 ms', () => {
    const cold = toVisualParams(makeModel({ phase: 'cold-open' }));
    const inv = toVisualParams(makeModel({ phase: 'investigation' }));
    let s = onModel(createAnimator(), cold, 100, 0);
    s = onModel(stepAnimator(s, cold, 10).state, inv, 100, 1000);
    let r = stepAnimator(s, inv, 1000);
    expect(r.frame.busy).toBe(true);
    expect(r.frame.camera.fov).toBeCloseTo(CAMERA_PRESETS['cold-open'].fov, 9);
    r = stepAnimator(r.state, inv, 1400);
    expect(r.frame.camera.fov).toBeGreaterThan(
      CAMERA_PRESETS.investigation.fov,
    );
    expect(r.frame.camera.fov).toBeLessThan(CAMERA_PRESETS['cold-open'].fov);
    r = stepAnimator(r.state, inv, 1000 + CAMERA_MOVE_MS);
    expect(r.frame.camera.fov).toBeCloseTo(CAMERA_PRESETS.investigation.fov, 9);
    expect(r.frame.busy).toBe(false);
  });

  it('cuts to the new preset under Reduced_Motion', () => {
    const cold = toVisualParams(
      makeModel({ phase: 'cold-open', reducedMotion: true }),
    );
    const inv = toVisualParams(
      makeModel({ phase: 'investigation', reducedMotion: true }),
    );
    let s = onModel(createAnimator(), cold, 100, 0);
    s = onModel(stepAnimator(s, cold, 10).state, inv, 100, 1000);
    const r = stepAnimator(s, inv, 1000);
    expect(r.frame.camera.fov).toBe(CAMERA_PRESETS.investigation.fov);
    expect(r.frame.busy).toBe(false);
  });
});

describe('cold-open to investigation (6.3)', () => {
  it('moves within one second, or cuts under Reduced_Motion', () => {
    expect(CAMERA_MOVE_MS).toBeLessThanOrEqual(1000);
    const cold = toVisualParams(makeModel({ phase: 'cold-open' }));
    const inv = toVisualParams(makeModel({ phase: 'investigation' }));
    let s = onModel(createAnimator(), cold, 100, 0);
    s = onModel(stepAnimator(s, cold, 10).state, inv, 100, 2000);
    const done = stepAnimator(s, inv, 2000 + 1000);
    expect(done.frame.busy).toBe(false);
    expect(done.frame.camera.position[0]).toBeCloseTo(
      CAMERA_PRESETS.investigation.position[0],
      9,
    );
  });
});
