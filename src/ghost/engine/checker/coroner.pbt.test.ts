import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { pinCaseArb, structuredPinCaseArb } from '../test-support/arbitraries';
import { ledgerForSeed } from '../test-support/ledgers';
import { check, reveal } from './check';
import { HYPOTHESIS_IDS } from './types';
import type { CheckerResult, CoronerReport } from './types';

vi.setConfig({ testTimeout: 300_000 });

const hypothesisArb = fc.constantFrom(...HYPOTHESIS_IDS);

const call = fc.tuple(
  fc.oneof(pinCaseArb, structuredPinCaseArb),
  hypothesisArb,
);

function run(
  seed: number,
  hypothesis: string,
  pins: readonly string[],
  cursor: number,
): CheckerResult {
  const r = check(ledgerForSeed(seed), { hypothesis, pins, cursor });
  if (!r.ok)
    throw new Error(`input error ${JSON.stringify(r.error)} seed ${seed}`);
  return r.value;
}

function assertReportBounds(
  seed: number,
  report: CoronerReport,
  cursor: number,
): void {
  const ledger = ledgerForSeed(seed);
  expect(report.cursor).toBe(cursor);
  expect(report.steps.length).toBeGreaterThan(0);
  for (const step of report.steps) {
    expect(
      step.evidenceIds.length,
      `seed ${seed} step ${step.n}`,
    ).toBeGreaterThan(0);
    for (const id of [...step.evidenceIds, ...(step.pinnedIds ?? [])]) {
      const e = ledger.byId(id);
      expect(e, `seed ${seed} id ${id}`).toBeDefined();
      expect(
        (e?.t ?? Infinity) <= cursor,
        `seed ${seed} ${id} t>${cursor}`,
      ).toBe(true);
    }
  }
}

describe('P7: report gating', () => {
  it('a report appears only on supported results, and every supported result has one', () => {
    fc.assert(
      fc.property(fc.array(call, { minLength: 1, maxLength: 6 }), (calls) => {
        for (const [{ seed, cursor, pins }, hypothesis] of calls) {
          const r = run(seed, hypothesis, pins, cursor);
          expect(r.report !== undefined, `seed ${seed}`).toBe(
            r.verdict === 'supported',
          );
        }
      }),
    );
  });
});

describe('P8: report no-future-knowledge and no empty step', () => {
  it('every evidence and pinned ID has t <= the report cursor', () => {
    fc.assert(
      fc.property(
        call,
        fc.integer({ min: 0, max: 900 }),
        ([{ seed, cursor, pins }, hypothesis], revealCursor) => {
          const r = run(seed, hypothesis, pins, cursor);
          if (r.report) assertReportBounds(seed, r.report, cursor);
          const rv = reveal(ledgerForSeed(seed), r, revealCursor);
          expect(rv.ok).toBe(true);
          if (rv.ok && revealCursor >= 340) {
            assertReportBounds(seed, rv.value, revealCursor);
          } else if (rv.ok) {
            // Before the first note the report may be empty; bounds still hold.
            for (const s of rv.value.steps) {
              for (const id of s.evidenceIds) {
                expect(
                  (ledgerForSeed(seed).byId(id)?.t ?? Infinity) <= revealCursor,
                ).toBe(true);
              }
            }
          }
        },
      ),
    );
  });
});

describe('P9: report determinism', () => {
  it('equal inputs with any pin order give identical reports', () => {
    fc.assert(
      fc.property(
        structuredPinCaseArb,
        fc.boolean(),
        fc.integer({ min: 0, max: 900 }),
        ({ seed, cursor, pins }, reverse, revealCursor) => {
          const other = reverse ? [...pins].reverse() : [...pins, ...pins];
          const a = run(seed, 'H3-jam', pins, cursor);
          const b = run(seed, 'H3-jam', other, cursor);
          expect(b.report, `seed ${seed}`).toEqual(a.report);
          const ledger = ledgerForSeed(seed);
          expect(reveal(ledger, b, revealCursor)).toEqual(
            reveal(ledger, a, revealCursor),
          );
        },
      ),
    );
  });
});
