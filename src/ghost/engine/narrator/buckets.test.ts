import { describe, expect, it, vi } from 'vitest';
import { CASE_1_BANDS } from '../../data/cases/case-1/scenario';
import { CASE_1_ENGINE } from '../case-1';
import { defaultLedger } from '../test-support/ledgers';
import {
  CASE_1_BUCKET_STARTS,
  bucketFor,
  deriveBoundaryTimes,
} from './buckets';

vi.setConfig({ testTimeout: 300_000 });

describe('bucket starts', () => {
  const derived = deriveBoundaryTimes(defaultLedger(), CASE_1_BANDS);

  it('the literal equals {0, 480, 606} plus the derived boundary times', () => {
    const expected = [...new Set([0, 480, 606, ...derived])].sort(
      (a, b) => a - b,
    );
    expect([...CASE_1_BUCKET_STARTS]).toEqual(expected);
    expect(CASE_1_BUCKET_STARTS).toHaveLength(13);
  });

  it('the last start is the first back-in-band winding temperature', () => {
    const [lo, hi] = CASE_1_BANDS.TMP;
    const back = defaultLedger().entries.find(
      (e) =>
        e.kind === 'sample' &&
        e.code === 'TMP' &&
        e.t > 403 &&
        e.raw >= lo &&
        e.raw <= hi,
    );
    expect(back?.t).toBe(885);
    expect(CASE_1_BUCKET_STARTS.at(-1)).toBe(885);
  });

  it.each([340, 370, 371, 380, 381, 403, 605, 660])(
    '%i is a bucket start',
    (t) => {
      expect(bucketFor(CASE_1_BUCKET_STARTS, t)).toBe(t);
    },
  );

  it('maps cursors to the largest start at or below them', () => {
    expect(bucketFor(CASE_1_BUCKET_STARTS, 0)).toBe(0);
    expect(bucketFor(CASE_1_BUCKET_STARTS, 339)).toBe(0);
    expect(bucketFor(CASE_1_BUCKET_STARTS, 379)).toBe(371);
    expect(bucketFor(CASE_1_BUCKET_STARTS, 884)).toBe(660);
    expect(bucketFor(CASE_1_BUCKET_STARTS, 900)).toBe(885);
  });

  it('CASE_1_ENGINE carries the case constants', () => {
    expect(CASE_1_ENGINE.caseId).toBe('case-1');
    expect(CASE_1_ENGINE.windowEndT).toBe(900);
    expect(CASE_1_ENGINE.bands).toBe(CASE_1_BANDS);
    expect(CASE_1_ENGINE.bucketStarts).toBe(CASE_1_BUCKET_STARTS);
  });
});
