import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { getEngineCase } from '../case-registry';
import { defaultLedger, ledgerForSeed } from '../test-support/ledgers';
import {
  cursorArb,
  pinCaseArb,
  structuredPinCaseArb,
} from '../test-support/arbitraries';
import { check, reveal } from './check';
import { HYPOTHESIS_IDS } from './types';

vi.setConfig({ testTimeout: 300_000 });

const engine = getEngineCase('case-1');
const { windowEndT } = engine.config;

describe('P6 case-driven validation', () => {
  it('BAD_CURSOR exactly outside [0, windowEndT]', () => {
    const ledger = defaultLedger();
    for (let cursor = -5; cursor <= windowEndT + 5; cursor++) {
      const r = check('case-1', ledger, {
        hypothesis: 'H3-jam',
        pins: [],
        cursor,
      });
      const outside = cursor < 0 || cursor > windowEndT;
      expect(!r.ok && r.error.code === 'BAD_CURSOR', `cursor ${cursor}`).toBe(
        outside,
      );
    }
  });

  it('words the cursor error with the case window', () => {
    const r = check('case-1', defaultLedger(), {
      hypothesis: 'H3-jam',
      pins: [],
      cursor: windowEndT + 1,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.message).toBe(
        `Cursor must be an integer from 0 to ${windowEndT}.`,
      );
      expect(windowEndT).toBe(900);
    }
  });

  it.each([0.5, NaN, Infinity, -0.5])('BAD_CURSOR for cursor %s', (cursor) => {
    const r = check('case-1', defaultLedger(), {
      hypothesis: 'H3-jam',
      pins: [],
      cursor,
    });
    expect(!r.ok && r.error.code).toBe('BAD_CURSOR');
    const prior = check('case-1', defaultLedger(), {
      hypothesis: 'H3-jam',
      pins: [],
      cursor: 0,
    });
    expect(prior.ok).toBe(true);
    if (!prior.ok) return;
    const v = reveal('case-1', defaultLedger(), prior.value, cursor);
    expect(!v.ok && v.error.code).toBe('BAD_CURSOR');
  });

  it('reveal needs a prior verdict and a cursor inside the window', () => {
    const none = reveal('case-1', defaultLedger(), null, 0);
    expect(!none.ok && none.error.code).toBe('NO_PRIOR_RESULT');
    const prior = check('case-1', defaultLedger(), {
      hypothesis: 'H3-jam',
      pins: [],
      cursor: 0,
    });
    if (!prior.ok) throw new Error('setup');
    for (const cursor of [-1, windowEndT + 1]) {
      const v = reveal('case-1', defaultLedger(), prior.value, cursor);
      expect(!v.ok && v.error.message).toBe(
        'Cursor must be an integer from 0 to 900.',
      );
    }
    expect(reveal('case-1', defaultLedger(), prior.value, windowEndT).ok).toBe(
      true,
    );
  });

  it.each(engine.hypotheses)('%s is a listed hypothesis', (hypothesis) => {
    const r = check('case-1', defaultLedger(), {
      hypothesis,
      pins: [],
      cursor: 0,
    });
    expect(r.ok).toBe(true);
  });

  it('BAD_HYPOTHESIS exactly for ids the case does not list', () => {
    const seen = { listed: 0, unlisted: 0 };
    const idArb = fc.oneof(
      { weight: 2, arbitrary: fc.constantFrom(...engine.hypotheses) },
      {
        weight: 2,
        arbitrary: fc
          .constantFrom(...engine.hypotheses)
          .map((h) => `${h} `)
          .filter((h) => !(engine.hypotheses as readonly string[]).includes(h)),
      },
      { weight: 3, arbitrary: fc.string() },
    );
    fc.assert(
      fc.property(idArb, (hypothesis) => {
        const listed = (engine.hypotheses as readonly string[]).includes(
          hypothesis,
        );
        seen[listed ? 'listed' : 'unlisted'] += 1;
        const r = check('case-1', defaultLedger(), {
          hypothesis,
          pins: [],
          cursor: 0,
        });
        expect(!r.ok && r.error.code === 'BAD_HYPOTHESIS').toBe(!listed);
      }),
      { numRuns: 200 },
    );
    expect(seen.listed).toBeGreaterThan(0);
    expect(seen.unlisted).toBeGreaterThan(0);
  });
});

describe('P7 the old call shape and the new one agree', () => {
  const caseArb = fc.oneof(pinCaseArb, structuredPinCaseArb);

  it('check and reveal return deep-equal results', () => {
    const seen = { supported: 0, other: 0, error: 0 };
    fc.assert(
      fc.property(
        caseArb,
        fc.constantFrom(...HYPOTHESIS_IDS, 'H9-unlisted'),
        cursorArb,
        ({ seed, cursor, pins }, hypothesis, revealCursor) => {
          const ledger = ledgerForSeed(seed);
          const accusation = { hypothesis, pins, cursor };
          const older = check(ledger, accusation);
          const newer = check('case-1', ledger, accusation);
          expect(newer).toEqual(older);
          if (!newer.ok) {
            seen.error += 1;
            return;
          }
          seen[newer.value.verdict === 'supported' ? 'supported' : 'other'] +=
            1;
          expect(reveal('case-1', ledger, newer.value, revealCursor)).toEqual(
            reveal(ledger, newer.value, revealCursor),
          );
        },
      ),
      { numRuns: 200 },
    );
    expect(seen.supported).toBeGreaterThan(0);
    expect(seen.other).toBeGreaterThan(0);
    expect(seen.error).toBeGreaterThan(0);
  });
});
