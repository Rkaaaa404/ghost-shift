import { describe, expect, it } from 'vitest';
import type { SampleEntry, SignalCode } from '../../sim';
import { CASE_1_BANDS } from '../../data/cases/case-1/scenario';
import { buildLedgerIndex } from '../data/ledger-index';
import type { LedgerIndex } from '../data/ledger-index';
import { defaultLedger } from '../test-support/ledgers';
import { buildProofBoard } from './proof-slots';

const index: LedgerIndex = buildLedgerIndex(defaultLedger());
const BANDED = ['CUR', 'TMP', 'SPD', 'VIB'] as const;

function samplesOf(code: SignalCode): SampleEntry[] {
  return index.samples[code].filter((s): s is SampleEntry => s !== undefined);
}

function isOut(e: SampleEntry): boolean {
  const [lo, hi] = CASE_1_BANDS[e.code as (typeof BANDED)[number]];
  return e.raw < lo || e.raw > hi;
}

function firstSample(
  codes: readonly SignalCode[],
  pred: (e: SampleEntry) => boolean,
): SampleEntry {
  for (const code of codes) {
    const hit = samplesOf(code).find(pred);
    if (hit !== undefined) return hit;
  }
  throw new Error('no sample matches the predicate on the default seed');
}

const NONE = [null, null, null] as const;

describe('buildProofBoard (gameplay-clarity 6.1 to 6.9)', () => {
  it('sorts the three example pins of 6.9 into the slots, complete', () => {
    const board = buildProofBoard(
      ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'],
      index,
    );
    expect(board.slots).toEqual([
      'EV-SPD-015610',
      'EV-SPD-015611',
      'EV-STS-015620-B1',
    ]);
    expect(board.supporting).toEqual([]);
    expect(board.needsStrainSignalTip).toBe(false);
    expect(board.complete).toBe(true);
  });

  it('puts an alarm in the Supporting_List and raises the Strain_Tip', () => {
    const board = buildProofBoard(['EV-ALM-1', 'EV-SPD-015611'], index);
    expect(board.slots).toEqual([null, 'EV-SPD-015611', null]);
    expect(board.supporting).toEqual(['EV-ALM-1']);
    expect(board.needsStrainSignalTip).toBe(true);
    expect(board.complete).toBe(false);
  });

  it('gives empty slots and complete false with no pins', () => {
    const board = buildProofBoard([], index);
    expect(board.slots).toEqual(NONE);
    expect(board.supporting).toEqual([]);
    expect(board.needsStrainSignalTip).toBe(false);
    expect(board.complete).toBe(false);
  });

  it('fills slot 1 alone from an in-band sample', () => {
    const normal = firstSample(
      ['TMP', 'CUR', 'SPD', 'VIB'],
      (e) => e.t > 0 && !isOut(e),
    );
    const board = buildProofBoard([normal.id], index);
    expect(board.slots).toEqual([normal.id, null, null]);
    expect(board.supporting).toEqual([]);
  });

  it('fills slot 2 alone from an out-of-band sample', () => {
    const moved = firstSample(['SPD', 'CUR', 'TMP', 'VIB'], (e) => isOut(e));
    const board = buildProofBoard([moved.id], index);
    expect(board.slots).toEqual([null, moved.id, null]);
  });

  it('fills slot 3 alone from a status change to 1', () => {
    const board = buildProofBoard(['EV-STS-020005-B2'], index);
    expect(index.tOf('EV-STS-020005-B2')).toBe(605);
    expect(board.slots).toEqual([null, null, 'EV-STS-020005-B2']);
  });

  it('leaves slot 3 empty for an alarm and raises the Strain_Tip', () => {
    const board = buildProofBoard(['EV-ALM-1'], index);
    expect(board.slots).toEqual(NONE);
    expect(board.supporting).toEqual(['EV-ALM-1']);
    expect(board.needsStrainSignalTip).toBe(true);
  });

  it('sends a trend entry and a note to the Supporting_List', () => {
    const trend = index.trend.VIB.entries[0];
    expect(trend).toBeDefined();
    const board = buildProofBoard([trend?.id ?? 'missing', 'EV-NOTE-3'], index);
    expect(board.slots).toEqual(NONE);
    expect(board.supporting).toEqual([trend?.id, 'EV-NOTE-3']);
  });

  it('does not let an in-band sample after slot 2 fill slot 1', () => {
    const moved = 'EV-SPD-015611';
    const later = [...BANDED]
      .flatMap((code) => samplesOf(code))
      .find((e) => !isOut(e) && e.t > 371);
    expect(later).toBeDefined();
    const board = buildProofBoard([moved, later?.id ?? 'missing'], index);
    expect(board.slots).toEqual([null, moved, null]);
    expect(board.supporting).toEqual([later?.id]);
  });

  it('prefers the code of slot 2 when two in-band samples share a time', () => {
    const spd = 'EV-SPD-015610';
    const cur = 'EV-CUR-015610';
    expect(index.sampleAt('CUR', 370)?.id).toBe(cur);
    const board = buildProofBoard([cur, spd, 'EV-SPD-015611'], index);
    expect(board.slots).toEqual([spd, 'EV-SPD-015611', null]);
    expect(board.supporting).toEqual([cur]);
  });

  it('counts a duplicate ID once', () => {
    const board = buildProofBoard(['EV-ALM-1', 'EV-ALM-1'], index);
    expect(board.supporting).toEqual(['EV-ALM-1']);
  });

  it('puts an ID the index cannot resolve in the Supporting_List without throwing', () => {
    const board = buildProofBoard(['EV-NOPE-1'], index);
    expect(board.slots).toEqual(NONE);
    expect(board.supporting).toEqual(['EV-NOPE-1']);
  });
});
