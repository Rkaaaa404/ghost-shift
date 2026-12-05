import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import cacheJson from '../../data/cases/case-1/testimony-cache.json';
import { HYPOTHESIS_IDS } from '../checker/types';
import { CASE_1_ENGINE } from '../case-1';
import { cursorArb, pinsArb, seedArb } from '../test-support/arbitraries';
import { ledgerForSeed } from '../test-support/ledgers';
import { WITNESSES } from '../witnesses';
import { parseTestimonyCache } from './cache';
import { QUESTION_INTENTS } from './intents';
import { narrate } from './narrate';
import type { NarrateRequest } from './types';

vi.setConfig({ testTimeout: 300_000 });

/**
 * P8 the cache follows the case: a cache labelled for another case is never
 * used. The result equals the no-cache result and never says `cache`.
 */

const parsed = parseTestimonyCache(cacheJson);
if (!parsed.ok) throw new Error('Committed cache does not parse.');
const cache = parsed.value;
const foreign = { ...cache, caseId: 'case-2' as const };

const verdictArb = fc.oneof(
  fc.constant(null),
  fc.record({
    hypothesis: fc.constantFrom(...HYPOTHESIS_IDS),
    verdict: fc.constantFrom('supported', 'contradicted', 'insufficient'),
    accusationCursor: fc.integer({ min: 0, max: 900 }),
  }),
);

const requestArb = fc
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
        } satisfies NarrateRequest,
      })),
  );

describe('P8 narrate and the cache case', () => {
  it('ignores a cache labelled for another case', async () => {
    const seen = { matching: 0, foreign: 0 };
    await fc.assert(
      fc.asyncProperty(requestArb, async ({ seed, req }) => {
        const ledger = ledgerForSeed(seed);
        const config = CASE_1_ENGINE;
        const none = await narrate(req, { ledger, config, cache: null });
        const other = await narrate(req, { ledger, config, cache: foreign });
        expect(other).toEqual(none);
        if (other.ok && other.value.kind === 'testimony') {
          expect(other.value.source).not.toBe('cache');
        }
        seen.foreign += 1;
        // Vacuity guard: the matching cache really is used for some requests.
        const own = await narrate(req, { ledger, config, cache });
        if (own.ok && own.value.kind === 'testimony') {
          if (own.value.source === 'cache') seen.matching += 1;
        }
      }),
      { numRuns: 100 },
    );
    expect(seen.foreign).toBeGreaterThan(0);
    expect(seen.matching).toBeGreaterThan(0);
  });
});
