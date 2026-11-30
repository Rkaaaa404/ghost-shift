import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { CASE_1_BANDS } from '../../data/cases/case-1/scenario';
import { defaultLedger } from '../test-support/ledgers';
import {
  CASE_1_BUCKET_STARTS,
  bucketFor,
  deriveBoundaryTimes,
} from './buckets';

vi.setConfig({ testTimeout: 300_000 });

const STARTS = CASE_1_BUCKET_STARTS;
const end = (start: number): number => {
  const i = STARTS.indexOf(start);
  return i === STARTS.length - 1 ? 901 : (STARTS[i + 1] as number);
};

describe('P15: bucket boundaries', () => {
  it('buckets are contiguous over [0, 901) and each cursor maps to exactly one', () => {
    expect(STARTS[0]).toBe(0);
    expect(
      STARTS.every((s, i) => i === 0 || s > (STARTS[i - 1] as number)),
    ).toBe(true);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 900 }), (cursor) => {
        const start = bucketFor(STARTS, cursor);
        const containing = STARTS.filter((s) => s <= cursor && cursor < end(s));
        expect(containing).toEqual([start]);
      }),
    );
  });

  it('no boundary time lies strictly inside a bucket (default seed, exhaustive)', () => {
    const times = deriveBoundaryTimes(defaultLedger(), CASE_1_BANDS);
    expect(times.length).toBeGreaterThan(0);
    for (const t of times) {
      for (const s of STARTS) {
        expect(
          s < t && t < end(s),
          `boundary ${t} is inside bucket [${s}, ${end(s)})`,
        ).toBe(false);
      }
    }
  });
});
