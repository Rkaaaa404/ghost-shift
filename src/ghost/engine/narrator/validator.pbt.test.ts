import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import type { EvidenceEntry, Witness } from '../../sim';
import { cursorArb, seedArb } from '../test-support/arbitraries';
import { ledgerForSeed } from '../test-support/ledgers';
import { WITNESSES } from '../witnesses';
import { allowedNumbers } from './numbers';
import { validateResponse } from './validator';
import type { ValidationContext } from './validator';

vi.setConfig({ testTimeout: 300_000 });

const PHRASES = [
  'I recorded this',
  'My reading was',
  'The log shows',
  'I noted the following',
];

interface Case {
  /** The ledger seed; part of every counterexample. */
  seed: number;
  cursor: number;
  witness: Witness;
  claims: { ids: string[]; text: string }[];
}

function toRaw(c: Case, claims = c.claims): string {
  return JSON.stringify({
    claims: claims.map((x) => ({ text: x.text, evidence_ids: x.ids })),
    unsupported: false,
  });
}

function ctxOf(c: Case): ValidationContext {
  return {
    ledger: ledgerForSeed(c.seed),
    cursor: c.cursor,
    witness: c.witness,
    pins: new Set(),
    supportedState: false,
  };
}

const caseArb: fc.Arbitrary<Case> = fc
  .tuple(seedArb, cursorArb, fc.constantFrom(...WITNESSES))
  .filter(([seed, cursor, witness]) =>
    ledgerForSeed(seed)
      .visibleAt(cursor)
      .some((e) => e.witness === witness),
  )
  .chain(([seed, cursor, witness]) => {
    const own = ledgerForSeed(seed)
      .visibleAt(cursor)
      .filter((e) => e.witness === witness);
    const claimArb = fc
      .tuple(
        fc.subarray(own, { minLength: 1, maxLength: Math.min(2, own.length) }),
        fc.constantFrom(...PHRASES),
      )
      .chain(([entries, phrase]) => {
        const allowed = [...allowedNumbers(entries)].sort();
        return fc
          .subarray(allowed, { maxLength: Math.min(5, allowed.length) })
          .map((numbers) => ({
            ids: entries.map((e: EvidenceEntry) => e.id as string),
            text: [phrase, ...numbers].join(' ; '),
          }));
      });
    return fc
      .array(claimArb, { minLength: 1, maxLength: 3 })
      .map((claims) => ({ seed, cursor, witness, claims }));
  });

describe('P14 no false rejection', () => {
  it('accepts responses built from own visible IDs and allowed numbers', () => {
    fc.assert(
      fc.property(caseArb, (c) => {
        const r = validateResponse(toRaw(c), ctxOf(c));
        expect(r.ok, JSON.stringify({ c, r })).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});

describe('P12 unknown and future ID rejection', () => {
  it('rejects an added unknown or future ID with check 2', () => {
    fc.assert(
      fc.property(
        caseArb,
        fc.nat(),
        fc.boolean(),
        fc.nat(),
        (c, claimPick, useFuture, futurePick) => {
          const ledger = ledgerForSeed(c.seed);
          const future = ledger.entries.filter((e) => e.t > c.cursor);
          const extra =
            useFuture && future.length > 0
              ? (future[futurePick % future.length] as EvidenceEntry).id
              : 'EV-SPD-999999';
          const i = claimPick % c.claims.length;
          const claims = c.claims.map((x, j) =>
            j === i ? { ...x, ids: [...x.ids, extra] } : x,
          );
          const r = validateResponse(toRaw(c, claims), ctxOf(c));
          expect(r.ok, JSON.stringify({ c, extra })).toBe(false);
          if (!r.ok) {
            expect(
              r.failures.some((f) => f.check === 2 && f.claimIndex === i),
            ).toBe(true);
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe('P13 uncited claim rejection', () => {
  it('rejects a claim with emptied evidence_ids with check 1', () => {
    fc.assert(
      fc.property(caseArb, fc.nat(), (c, claimPick) => {
        const i = claimPick % c.claims.length;
        const claims = c.claims.map((x, j) =>
          j === i ? { ...x, ids: [] } : x,
        );
        const r = validateResponse(toRaw(c, claims), ctxOf(c));
        expect(r.ok, JSON.stringify({ c })).toBe(false);
        if (!r.ok) {
          expect(
            r.failures.some((f) => f.check === 1 && f.claimIndex === i),
          ).toBe(true);
        }
      }),
      { numRuns: 200 },
    );
  });
});
