import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { CASE_1_BANDS as B } from '../../data/cases/case-1/scenario';
import type { EvidenceEntry } from '../../sim';
import { pinCaseArb, structuredPinCaseArb } from '../test-support/arbitraries';
import { ledgerForSeed } from '../test-support/ledgers';
import { check } from './check';
import { HYPOTHESIS_IDS } from './types';
import type { CheckerResult, HypothesisId } from './types';

vi.setConfig({ testTimeout: 300_000 });

const hypothesisArb = fc.constantFrom(...HYPOTHESIS_IDS);

function run(
  seed: number,
  hypothesis: string,
  pins: readonly string[],
  cursor: number,
): CheckerResult {
  const r = check(ledgerForSeed(seed), { hypothesis, pins, cursor });
  if (!r.ok)
    throw new Error(
      `unexpected input error ${JSON.stringify(r.error)} (seed ${seed})`,
    );
  return r.value;
}

describe('P1: pin-order independence', () => {
  it('shuffled or duplicated pins give an identical result', () => {
    fc.assert(
      fc.property(
        pinCaseArb,
        hypothesisArb,
        fc.nat({ max: 50 }),
        fc.boolean(),
        fc.array(fc.nat({ max: 50 }), { maxLength: 4 }),
        ({ seed, cursor, pins }, hypothesis, rotation, reverse, dupIdx) => {
          const base = run(seed, hypothesis, pins, cursor);
          const rot = pins.length === 0 ? 0 : rotation % pins.length;
          let shuffled = [...pins.slice(rot), ...pins.slice(0, rot)];
          if (reverse) shuffled.reverse();
          if (pins.length > 0) {
            shuffled = [
              ...shuffled,
              ...dupIdx.map((i) => pins[i % pins.length] as string),
            ];
          }
          expect(run(seed, hypothesis, shuffled, cursor)).toEqual(base);
        },
      ),
    );
  });
});

describe('P2: no future knowledge in checker output', () => {
  it('every contradicting and candidate ID has t <= cursor', () => {
    fc.assert(
      fc.property(
        pinCaseArb,
        hypothesisArb,
        ({ seed, cursor, pins }, hypothesis) => {
          const ledger = ledgerForSeed(seed);
          const r = run(seed, hypothesis, pins, cursor);
          const ids = [
            ...r.contradictingIds,
            ...r.missingEvidence.flatMap((m) => m.candidateIds),
          ];
          for (const id of ids) {
            const entry = ledger.byId(id);
            expect(entry, `${id} (seed ${seed})`).toBeDefined();
            expect((entry as EvidenceEntry).t).toBeLessThanOrEqual(cursor);
          }
        },
      ),
    );
  });
});

const decoyArb = fc.constantFrom<HypothesisId>(
  'H1-motor-thermal',
  'H2-bearing',
);

describe('P3: decoys are never supported', () => {
  it('H1 and H2 are never supported for any cursor and visible pin set', () => {
    fc.assert(
      fc.property(
        fc.oneof(pinCaseArb, structuredPinCaseArb),
        decoyArb,
        ({ seed, cursor, pins }, hypothesis) => {
          expect(run(seed, hypothesis, pins, cursor).verdict).not.toBe(
            'supported',
          );
        },
      ),
    );
  });
});

/** Independent oracle: raw-value checks written directly against the case bands. */
function oracleSupported(
  ledger: ReturnType<typeof ledgerForSeed>,
  pins: readonly string[],
): boolean {
  const entries = pins.map((id) => ledger.byId(id) as EvidenceEntry);
  const spd = (e: EvidenceEntry) => e.kind === 'sample' && e.code === 'SPD';
  const a = entries.some(
    (e) => spd(e) && (e.raw as number) < B.SPD[0] && e.t >= 370,
  );
  const b = entries.some(
    (e) =>
      (e.kind === 'sample' &&
        e.code === 'CUR' &&
        (e.raw as number) > B.CUR[1] &&
        e.t >= 370) ||
      e.id === 'EV-STS-015620-B1',
  );
  const c = entries.some(
    (e) =>
      spd(e) &&
      (e.raw as number) >= B.SPD[0] &&
      (e.raw as number) <= B.SPD[1] &&
      e.t <= 370,
  );
  return a && b && c;
}

describe('P4: H3 exact support', () => {
  it('is supported iff (a), (b) and (c) hold, and never contradicted', () => {
    fc.assert(
      fc.property(
        fc.oneof(pinCaseArb, structuredPinCaseArb),
        ({ seed, cursor, pins }) => {
          const r = run(seed, 'H3-jam', pins, cursor);
          expect(r.verdict).not.toBe('contradicted');
          expect(r.verdict === 'supported').toBe(
            oracleSupported(ledgerForSeed(seed), pins),
          );
        },
      ),
    );
  });

  it('exercises both outcomes', () => {
    let supported = 0;
    let insufficient = 0;
    fc.assert(
      fc.property(structuredPinCaseArb, ({ seed, cursor, pins }) => {
        if (run(seed, 'H3-jam', pins, cursor).verdict === 'supported')
          supported++;
        else insufficient++;
      }),
      { numRuns: 200 },
    );
    expect(supported).toBeGreaterThan(0);
    expect(insufficient).toBeGreaterThan(0);
  });
});

describe('P5: H3 monotonicity', () => {
  it('adding visible pins to a supported accusation keeps it supported', () => {
    fc.assert(
      fc.property(
        structuredPinCaseArb,
        fc.nat(),
        fc.nat({ max: 5 }),
        ({ seed, cursor, pins }, start, count) => {
          const ledger = ledgerForSeed(seed);
          if (run(seed, 'H3-jam', pins, cursor).verdict !== 'supported') return;
          const visible = ledger.visibleAt(cursor);
          const extra = Array.from(
            { length: count },
            (_, i) =>
              (visible[(start + i * 97) % visible.length] as EvidenceEntry)
                .id as string,
          );
          expect(run(seed, 'H3-jam', [...pins, ...extra], cursor).verdict).toBe(
            'supported',
          );
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe('P6: decoy pin independence', () => {
  it('H1 and H2 results ignore the pin set', () => {
    fc.assert(
      fc.property(
        pinCaseArb,
        decoyArb,
        ({ seed, cursor, pins }, hypothesis) => {
          const withPins = run(seed, hypothesis, pins, cursor);
          const without = run(seed, hypothesis, [], cursor);
          const strip = (r: CheckerResult) => ({ ...r, pins: [] });
          expect(strip(withPins)).toEqual(strip(without));
        },
      ),
    );
  });
});

describe('P4 sanity', () => {
  it('the oracle agrees on the canonical supported set', () => {
    const ledger = ledgerForSeed(1);
    expect(
      oracleSupported(ledger, [
        'EV-SPD-015610',
        'EV-SPD-015611',
        'EV-STS-015620-B1',
      ]),
    ).toBe(true);
    expect(oracleSupported(ledger, ['EV-SPD-015611', 'EV-STS-015620-B1'])).toBe(
      false,
    );
  });
});
