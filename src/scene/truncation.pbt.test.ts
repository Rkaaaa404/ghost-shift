import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CASE_1_DEFAULT_SEED } from '../data/cases/case-1/scenario';
import { ledgerFromEntries, runCase } from '../sim';
import type { Witness } from '../sim';
import { deriveSceneViewModel } from '../ui/scene-model';
import { toVisualParams } from './mapping';

// P13: the scene's view of the case at cursor c depends only on evidence visible at c (17.2).
// The ledger is rebuilt from the visible slice alone, so any read of later evidence would differ.
const WITNESSES: readonly Witness[] = [
  'drive',
  'stator',
  'belt',
  'logbook',
  'bearing',
  'day-shift',
  'night-watch',
];
const L = runCase('case-1', CASE_1_DEFAULT_SEED).ledger;

describe('P13 truncation through the mapping', () => {
  it('gives the same params from the full ledger and from the visible slice', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 900 }),
        fc.constantFrom<'cold-open' | 'investigation'>('cold-open', 'investigation'),
        fc.boolean(),
        fc.option(fc.constantFrom(...WITNESSES), { nil: null }),
        (c, phase, reducedMotion, selectedWitness) => {
          const flags = {
            phase,
            reducedMotion,
            selectedWitness,
          };
          expect(L.visibleAt(c).every((e) => e.t <= c)).toBe(true);
          const truncated = ledgerFromEntries(L.visibleAt(c), L.wireTapAt(c));
          expect(
            toVisualParams(deriveSceneViewModel(truncated, c, flags)),
          ).toEqual(toVisualParams(deriveSceneViewModel(L, c, flags)));
        },
      ),
      { numRuns: 50 },
    );
  }, 60_000);
});
