import { describe, expect, it } from 'vitest';
import { CASE_1_BANDS } from '../data/cases/case-1/scenario';
import { TMP_IN_BAND_MAX, VIB_IN_BAND_MAX } from './constants';

// The scene may not import src/data (D5), so it holds copies of two band limits.
// This test file is never shipped and may read the case data (D16).
describe('copied thresholds match the Case 1 bands (17.1)', () => {
  it('TMP_IN_BAND_MAX is the TMP band upper bound', () => {
    expect(TMP_IN_BAND_MAX).toBe(CASE_1_BANDS.TMP[1]);
  });

  it('VIB_IN_BAND_MAX is the VIB band upper bound', () => {
    expect(VIB_IN_BAND_MAX).toBe(CASE_1_BANDS.VIB[1]);
  });
});
