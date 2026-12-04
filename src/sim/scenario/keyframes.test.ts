import { describe, expect, it } from 'vitest';
import { CASE_1 } from '../../data/cases/case-1/scenario';
import { evalKeyframes } from './keyframes';
import { getCaseNotes, getCaseScript } from './registry';
import type { CaseId } from './case-id';

describe('evalKeyframes', () => {
  it('speedProfile: held, linear, and held again', () => {
    const p = CASE_1.speedProfile;
    expect(evalKeyframes(p, -30_000_000)).toBe(1200);
    expect(evalKeyframes(p, 370_000)).toBe(1200);
    expect(evalKeyframes(p, 374_000)).toBe(810);
    expect(evalKeyframes(p, 378_000)).toBe(420);
    expect(evalKeyframes(p, 475_000)).toBe(210);
    expect(evalKeyframes(p, 480_000)).toBe(0);
    expect(evalKeyframes(p, 900_000)).toBe(0);
  });

  it('loadProfile: round(10 x value) = 120 + 0.16 m, 136 at 380.0', () => {
    const p = CASE_1.loadProfile;
    for (let m = 0; m <= 100; m++) {
      const dA = Math.round(10 * evalKeyframes(p, 370_000 + 100 * m));
      expect(dA).toBe(Math.round(120 + (16 * m) / 100));
    }
    expect(Math.round(10 * evalKeyframes(p, 380_000))).toBe(136);
    expect(Math.round(10 * evalKeyframes(p, 600_000))).toBe(136);
    expect(Math.round(10 * evalKeyframes(p, 0))).toBe(120);
  });

  it('rejects an empty keyframe list', () => {
    expect(() => evalKeyframes([], 0)).toThrow(RangeError);
  });
});

describe('registry', () => {
  it('maps case-1 and rejects unknown IDs', () => {
    expect(getCaseScript('case-1')).toBe(CASE_1);
    expect(getCaseNotes('case-1')).toHaveLength(3);
    expect(() => getCaseScript('case-9' as CaseId)).toThrow();
    expect(() => getCaseNotes('case-9' as CaseId)).toThrow();
  });
});
