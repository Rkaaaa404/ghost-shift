import { describe, expect, it } from 'vitest';
import { CASE_IDS } from '../sim';
import { getCaseScript } from '../sim/scenario/registry';
import {
  getEngineCase,
  isRegisteredCase,
  registeredCaseIds,
} from './case-registry';
import { CASE_1_ENGINE } from './case-1';

describe('P2 engine registry', () => {
  it('lists Case 1 only, in CASE_IDS order', () => {
    expect(registeredCaseIds()).toEqual(['case-1']);
    const order = registeredCaseIds().map((id) => CASE_IDS.indexOf(id));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('points the Case 1 entry at CASE_1_ENGINE', () => {
    expect(getEngineCase('case-1').config).toBe(CASE_1_ENGINE);
  });

  describe.each(registeredCaseIds())('%s', (id) => {
    const entry = getEngineCase(id);
    const script = getCaseScript(id);

    it('carries its own id', () => {
      expect(entry.caseId).toBe(id);
      expect(entry.config.caseId).toBe(id);
    });

    it('agrees with the sim script on seed, window and bands', () => {
      expect(entry.config.defaultSeed).toBe(script.defaultSeed);
      expect(entry.config.windowEndT).toBe(script.windowEndT);
      expect(entry.config.bands).toEqual(script.bands);
    });

    it('has bucket starts that increase strictly from 0 within the window', () => {
      const starts = entry.config.bucketStarts;
      expect(starts[0]).toBe(0);
      for (let i = 1; i < starts.length; i++) {
        expect(starts[i]).toBeGreaterThan(starts[i - 1] as number);
      }
      expect(starts[starts.length - 1] as number).toBeLessThanOrEqual(
        entry.config.windowEndT,
      );
    });

    it('is registered', () => {
      expect(isRegisteredCase(id)).toBe(true);
    });
  });
});
