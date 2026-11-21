import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Witness } from '../sim';
import { BOUNDARY_CURSORS, WINDOW_END_T } from './constants';
import { deriveSceneViewModel } from './scene-model';
import type { SceneFlags } from './scene-model';
import { ledgerForSeed, truncated } from './test-support/ledgers';

const seedArb = fc.integer({ min: 0, max: 0xffffffff });
const cursorArb = fc.oneof(
  fc.integer({ min: 0, max: WINDOW_END_T }),
  fc.constantFrom(...BOUNDARY_CURSORS),
);
const flagsArb: fc.Arbitrary<SceneFlags> = fc.record({
  phase: fc.constantFrom('cold-open', 'investigation'),
  reducedMotion: fc.boolean(),
  selectedWitness: fc.constantFrom<Witness | null>(
    null,
    'drive',
    'stator',
    'belt',
    'logbook',
    'bearing',
    'day-shift',
    'night-watch',
  ),
});

describe('P17: the scene model is cursor-bounded', () => {
  it('is the same from the full ledger and the truncated ledger', () => {
    fc.assert(
      fc.property(
        seedArb,
        fc.array(cursorArb, { minLength: 1, maxLength: 8 }),
        flagsArb,
        (seed, cursors, flags) => {
          const ledger = ledgerForSeed(seed);
          for (const c of cursors) {
            expect(
              deriveSceneViewModel(ledger, c, flags),
              `seed ${seed}, cursor ${c}`,
            ).toEqual(deriveSceneViewModel(truncated(ledger, c), c, flags));
          }
        },
      ),
      { numRuns: 25 },
    );
  }, 180_000);
});
