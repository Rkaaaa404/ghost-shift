import { describe, expect, it, vi } from 'vitest';
import { CASE_1_DEFAULT_SEED } from '../../data/cases/case-1/scenario';
import type { EvidenceLedger } from '../../sim';
import { defaultLedger, ledgerForSeed } from '../test-support/ledgers';
import { check } from './check';
import type { CheckerResult } from './types';

vi.setConfig({ testTimeout: 300_000 });

const GENERATED_SEEDS = Array.from({ length: 25 }, (_, i) => 2000 + i * 104729);
const LEDGERS: ReadonlyArray<readonly [number, EvidenceLedger]> = [
  [CASE_1_DEFAULT_SEED, defaultLedger()],
  ...GENERATED_SEEDS.map((s) => [s, ledgerForSeed(s)] as const),
];

function ok(
  ledger: EvidenceLedger,
  hypothesis: string,
  pins: string[],
  cursor: number,
): CheckerResult {
  const r = check(ledger, { hypothesis, pins, cursor });
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
}

describe.each(LEDGERS)('Case 1 examples (seed %i)', (_seed, ledger) => {
  it('H1 at 370 is insufficient', () => {
    const r = ok(ledger, 'H1-motor-thermal', [], 370);
    expect(r.verdict).toBe('insufficient');
    expect(r.contradictingIds).toEqual([]);
    expect(r.missingEvidence).toEqual([]);
  });

  it('H1 at 371 is contradicted by the first low speed sample', () => {
    const r = ok(ledger, 'H1-motor-thermal', [], 371);
    expect(r.verdict).toBe('contradicted');
    expect(r.contradictingIds).toEqual(['EV-SPD-015611']);
  });

  it.each([381, 403, 900])(
    'H1 at %i lists speed, torque latch and current',
    (cursor) => {
      const r = ok(ledger, 'H1-motor-thermal', [], cursor);
      expect(r.verdict).toBe('contradicted');
      expect(r.contradictingIds).toEqual([
        'EV-SPD-015611',
        'EV-STS-015620-B1',
        'EV-CUR-015621',
      ]);
    },
  );

  it('H2 at 0 is contradicted by the flat vibration trend', () => {
    const r = ok(ledger, 'H2-bearing', [], 0);
    expect(r.verdict).toBe('contradicted');
    expect(r.contradictingIds.length).toBeGreaterThanOrEqual(1);
    expect(r.contradictingIds.every((id) => id.startsWith('EV-TRD-VIB-'))).toBe(
      true,
    );
  });

  it('H3 is supported with the in-band 015609 or 015610 reading', () => {
    for (const early of ['EV-SPD-015609', 'EV-SPD-015610']) {
      const r = ok(
        ledger,
        'H3-jam',
        [early, 'EV-SPD-015611', 'EV-STS-015620-B1'],
        380,
      );
      expect(r.verdict).toBe('supported');
      expect(r.missingEvidence).toEqual([]);
      expect(r.contradictingIds).toEqual([]);
    }
  });

  it('H3 without an in-band pre-drop sample is insufficient with one H3-c item', () => {
    const r = ok(ledger, 'H3-jam', ['EV-SPD-015611', 'EV-STS-015620-B1'], 380);
    expect(r.verdict).toBe('insufficient');
    expect(r.missingEvidence).toEqual([
      { condition: 'H3-c', candidateIds: ['EV-SPD-015610'] },
    ]);
  });
});

describe('checker input errors', () => {
  const ledger = defaultLedger();

  it.each([-1, 901, 1.5, Number.NaN])('rejects cursor %s', (cursor) => {
    const r = check(ledger, { hypothesis: 'H3-jam', pins: [], cursor });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('BAD_CURSOR');
  });

  it('rejects an unknown hypothesis', () => {
    const r = check(ledger, { hypothesis: 'H9-ghost', pins: [], cursor: 10 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('BAD_HYPOTHESIS');
  });

  it('gives unknown and future pins the same message', () => {
    const unknown = check(ledger, {
      hypothesis: 'H3-jam',
      pins: ['EV-NOPE-1'],
      cursor: 380,
    });
    const future = check(ledger, {
      hypothesis: 'H3-jam',
      pins: ['EV-TMP-015643'],
      cursor: 380,
    });
    expect(unknown.ok || future.ok).toBe(false);
    if (!unknown.ok && !future.ok) {
      expect(unknown.error.code).toBe('BAD_PINS');
      expect(future.error.code).toBe('BAD_PINS');
      expect(unknown.error.message).toBe(future.error.message);
      expect(unknown.error.message).toBe(
        'Pinned evidence is not available at this cursor.',
      );
      expect(unknown.error.ids).toEqual(['EV-NOPE-1']);
      expect(future.error.ids).toEqual(['EV-TMP-015643']);
    }
  });

  it('lists all offenders sorted by string and checks the cursor first', () => {
    const r = check(ledger, {
      hypothesis: 'H3-jam',
      pins: ['EV-ZZZ', 'EV-AAA', 'EV-ZZZ'],
      cursor: 5,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.ids).toEqual(['EV-AAA', 'EV-ZZZ']);
    const bad = check(ledger, {
      hypothesis: 'nope',
      pins: ['EV-ZZZ'],
      cursor: -1,
    });
    if (!bad.ok) expect(bad.error.code).toBe('BAD_CURSOR');
  });

  it('sorts and deduplicates the echoed pins', () => {
    const r = check(ledger, {
      hypothesis: 'H3-jam',
      pins: [
        'EV-STS-015620-B1',
        'EV-SPD-015611',
        'EV-STS-015620-B1',
        'EV-SPD-015610',
      ],
      cursor: 380,
    });
    expect(r.ok && r.value.pins).toEqual([
      'EV-SPD-015610',
      'EV-SPD-015611',
      'EV-STS-015620-B1',
    ]);
  });
});
