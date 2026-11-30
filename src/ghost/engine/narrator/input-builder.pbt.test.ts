import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import type { EvidenceEntry } from '../../sim';
import { CASE_1_ENGINE } from '../case-1';
import type { CheckerResult } from '../checker/types';
import { HYPOTHESIS_IDS } from '../checker/types';
import { cursorArb, pinsArb, seedArb } from '../test-support/arbitraries';
import { ledgerForSeed } from '../test-support/ledgers';
import { WITNESSES } from '../witnesses';
import { QUESTION_INTENTS } from './intents';
import { buildNarratorInput, mandatoryEntries } from './input-builder';
import type { NarrateRequest } from './types';

vi.setConfig({ testTimeout: 300_000 });

interface Case {
  /** The ledger seed; part of every counterexample. */
  seed: number;
  req: NarrateRequest;
}

const verdictArb = fc.oneof(
  fc.constant(null),
  fc.record({
    hypothesis: fc.constantFrom(...HYPOTHESIS_IDS),
    verdict: fc.constantFrom<CheckerResult['verdict']>(
      'supported',
      'contradicted',
      'insufficient',
    ),
    accusationCursor: fc.integer({ min: 0, max: 900 }),
  }),
);

const caseArb: fc.Arbitrary<Case> = fc
  .tuple(seedArb, cursorArb, fc.constantFrom(...WITNESSES))
  .chain(([seed, cursor, witness]) =>
    fc
      .tuple(
        pinsArb(ledgerForSeed(seed), cursor),
        fc.constantFrom(...QUESTION_INTENTS),
        verdictArb,
      )
      .map(([pins, intent, verdict]) => ({
        seed,
        req: {
          caseId: 'case-1' as const,
          witness,
          cursor,
          pins,
          question: { intent },
          verdict,
        },
      })),
  );

function build(c: Case) {
  const out = buildNarratorInput(
    ledgerForSeed(c.seed),
    CASE_1_ENGINE,
    c.req,
    'narrator-v1',
  );
  if (!out.ok) throw new Error(JSON.stringify({ c, error: out.error }));
  return out.value;
}

describe('P10 narrator input has no future knowledge', () => {
  it('every entry is visible; evidence is own-witness only', () => {
    fc.assert(
      fc.property(caseArb, (c) => {
        const ledger = ledgerForSeed(c.seed);
        const input = build(c);
        for (const item of [...input.evidence, ...input.pinned]) {
          const e = ledger.byId(item.id) as EvidenceEntry;
          expect(e.t, JSON.stringify(c)).toBeLessThanOrEqual(c.req.cursor);
        }
        for (const item of input.evidence) {
          expect(item.witness, JSON.stringify(c)).toBe(c.req.witness);
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe('P11 mandatory selection', () => {
  it('includes every visible mandatory entry within the bound, deterministically', () => {
    fc.assert(
      fc.property(caseArb, (c) => {
        const ledger = ledgerForSeed(c.seed);
        const own = ledger
          .visibleAt(c.req.cursor)
          .filter((e) => e.witness === c.req.witness);
        const mandatory = mandatoryEntries(
          own,
          c.req.witness,
          CASE_1_ENGINE.bands,
        );
        const input = build(c);
        const got = input.evidence.map((e) => e.id as string);
        for (const m of mandatory) {
          expect(got, JSON.stringify(c)).toContain(m.id);
        }
        expect(input.evidence.length).toBeLessThanOrEqual(12);
        expect(build(c)).toEqual(input);
      }),
      { numRuns: 300 },
    );
  });
});
