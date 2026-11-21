import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { CASE_1_ENGINE } from '../case-1';
import { cursorArb, pinsArb, seedArb } from '../test-support/arbitraries';
import { ledgerForSeed } from '../test-support/ledgers';
import { WITNESSES } from '../witnesses';
import { QUESTION_INTENTS } from './intents';
import { narrate } from './narrate';
import { createFakeProvider } from './providers/fake';
import type { FakeStep } from './providers/fake';
import { effectiveVerdict } from './types';
import type { NarrateRequest } from './types';
import { validateResponse } from './validator';
import { HYPOTHESIS_IDS } from '../checker/types';

vi.setConfig({ testTimeout: 300_000 });

const claim = (id: string[], text = 'I saw something.') =>
  JSON.stringify({
    claims: [{ text, evidence_ids: id }],
    unsupported: false,
  });

const stepArb: fc.Arbitrary<FakeStep> = fc.constantFrom<FakeStep>(
  { kind: 'valid' },
  { kind: 'raw', text: 'not json {' },
  { kind: 'raw', text: '{"claims":[],"unsupported":false}' },
  { kind: 'raw', text: '{"claims":"x","unsupported":false,"extra":1}' },
  { kind: 'raw', text: claim(['EV-ZZZ-000000']) },
  { kind: 'raw', text: claim(['EV-SPD-015700']) },
  { kind: 'raw', text: claim([]) },
  {
    kind: 'raw',
    text: claim(['EV-SPD-015610'], 'It was a jam, therefore 99 rpm.'),
  },
  { kind: 'throw' },
  { kind: 'hang' },
);

const verdictArb = fc.oneof(
  fc.constant(null),
  fc.record({
    hypothesis: fc.constantFrom(...HYPOTHESIS_IDS),
    verdict: fc.constantFrom('supported', 'contradicted', 'insufficient'),
    accusationCursor: fc.integer({ min: 0, max: 900 }),
  }),
);

const caseArb = fc
  .tuple(seedArb, cursorArb, fc.constantFrom(...WITNESSES))
  .chain(([seed, cursor, witness]) =>
    fc
      .tuple(
        pinsArb(ledgerForSeed(seed), cursor),
        fc.constantFrom(...QUESTION_INTENTS),
        verdictArb,
        fc.array(stepArb, { maxLength: 3 }),
      )
      .map(([pins, intent, verdict, script]) => ({
        seed,
        script,
        req: {
          caseId: 'case-1' as const,
          witness,
          cursor,
          pins,
          question: { intent },
          verdict,
        } satisfies NarrateRequest,
      })),
  );

describe('narrate() properties', () => {
  it('P10 provider inputs hold only visible own or pinned entries', async () => {
    await fc.assert(
      fc.asyncProperty(caseArb, async ({ seed, script, req }) => {
        const ledger = ledgerForSeed(seed);
        const fake = createFakeProvider({ script });
        await narrate(req, {
          ledger,
          config: CASE_1_ENGINE,
          cache: null,
          provider: fake,
          acquireLiveCall: () => true,
          attemptTimeoutMs: 5,
        });
        const pins = new Set(req.pins);
        for (const input of fake.inputs) {
          for (const e of input.evidence) {
            expect(ledger.byId(e.id)?.t ?? Infinity).toBeLessThanOrEqual(
              req.cursor,
            );
            expect(e.witness).toBe(req.witness);
          }
          for (const e of input.pinned) {
            expect(ledger.byId(e.id)?.t ?? Infinity).toBeLessThanOrEqual(
              req.cursor,
            );
            expect(pins.has(e.id)).toBe(true);
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  it('P17 every testimony validates and hides provider errors', async () => {
    await fc.assert(
      fc.asyncProperty(caseArb, async ({ seed, script, req }) => {
        const ledger = ledgerForSeed(seed);
        const out = await narrate(req, {
          ledger,
          config: CASE_1_ENGINE,
          cache: null,
          provider: createFakeProvider({ script }),
          acquireLiveCall: () => true,
          attemptTimeoutMs: 5,
        });
        if (!out.ok)
          throw new Error(JSON.stringify({ seed, req, error: out.error }));
        const n = out.value;
        expect(JSON.stringify(n)).not.toContain('Fake provider failure');
        if (n.kind === 'testimony') {
          const v = validateResponse(
            { claims: n.claims, unsupported: n.unsupported },
            {
              ledger,
              cursor: req.cursor,
              witness: req.witness,
              pins: new Set(req.pins),
              supportedState: effectiveVerdict(req)?.verdict === 'supported',
            },
          );
          if (!v.ok)
            throw new Error(
              JSON.stringify({ seed, req, script, n, failures: v.failures }),
            );
        }
      }),
      { numRuns: 150 },
    );
  });

  it('P18 without a provider, equal inputs give equal narrations', async () => {
    await fc.assert(
      fc.asyncProperty(caseArb, async ({ seed, req }) => {
        const d = {
          ledger: ledgerForSeed(seed),
          config: CASE_1_ENGINE,
          cache: null,
        };
        const a = await narrate(req, d);
        const b = await narrate(req, d);
        expect(a).toEqual(b);
      }),
      { numRuns: 100 },
    );
  });
});
