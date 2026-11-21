import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_INTERNAL_WIDTH } from '../constants';
import { internalSize } from './internal-size';

describe('P14 internal size', () => {
  it('stays within the cap, the container and the aspect ratio', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1, max: 10_000, noNaN: true }),
        fc.double({ min: 1, max: 10_000, noNaN: true }),
        (cssW, cssH) => {
          const { w, h } = internalSize(cssW, cssH);
          expect(h).toBeLessThanOrEqual(240);
          expect(h).toBeLessThanOrEqual(cssH);
          expect(w).toBeLessThanOrEqual(cssW);
          expect(w).toBeLessThanOrEqual(MAX_INTERNAL_WIDTH);
          expect(cssH / h).toBeGreaterThanOrEqual(1);
          const capped = w === MAX_INTERNAL_WIDTH || w === Math.floor(cssW);
          if (!capped) {
            expect(Math.abs(w / h - cssW / cssH)).toBeLessThanOrEqual(1 / h);
          }
        },
      ),
      { numRuns: 200 },
    );
  }, 60_000);
});
