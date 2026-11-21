import * as fc from 'fast-check';
import { describe, it, vi } from 'vitest';
import { CASE_1_ENGINE } from '../case-1';
import { cursorArb, pinsArb, seedArb } from '../test-support/arbitraries';
import { ledgerForSeed } from '../test-support/ledgers';
import { WITNESSES } from '../witnesses';
import { QUESTION_INTENTS } from './intents';
import { templateTestimony } from './template';
import { validateResponse } from './validator';

vi.setConfig({ testTimeout: 300_000 });

describe('P16 template testimony always validates', () => {
  it('passes validateResponse for every witness, cursor, pins, intent and state', () => {
    fc.assert(
      fc.property(
        seedArb,
        cursorArb,
        fc.constantFrom(...WITNESSES),
        fc.constantFrom(...QUESTION_INTENTS),
        fc.boolean(),
        fc.nat(),
        (seed, cursor, witness, intent, supportedState, pinSeed) => {
          const ledger = ledgerForSeed(seed);
          const own = ledger
            .visibleAt(cursor)
            .some((e) => e.witness === witness);
          if (!own) return true;
          const visible = ledger.visibleAt(cursor);
          const pins = visible
            .filter((_, i) => (i + pinSeed) % 97 === 0)
            .map((e) => e.id as string);
          const response = templateTestimony(
            ledger,
            CASE_1_ENGINE,
            witness,
            cursor,
            pins,
            intent,
            supportedState,
          );
          const v = validateResponse(response, {
            ledger,
            cursor,
            witness,
            pins: new Set(pins),
            supportedState,
          });
          if (!v.ok) {
            throw new Error(
              JSON.stringify({
                seed,
                cursor,
                witness,
                intent,
                response,
                failures: v.failures,
              }),
            );
          }
          return true;
        },
      ),
      { numRuns: 300 },
    );
  });

  it('also validates with generated pin sets', () => {
    const caseArb = fc
      .tuple(seedArb, cursorArb, fc.constantFrom(...WITNESSES))
      .chain(([seed, cursor, witness]) =>
        pinsArb(ledgerForSeed(seed), cursor).map((pins) => ({
          seed,
          cursor,
          witness,
          pins,
        })),
      );
    fc.assert(
      fc.property(caseArb, ({ seed, cursor, witness, pins }) => {
        const ledger = ledgerForSeed(seed);
        if (!ledger.visibleAt(cursor).some((e) => e.witness === witness)) {
          return true;
        }
        const response = templateTestimony(
          ledger,
          CASE_1_ENGINE,
          witness,
          cursor,
          pins,
          'observe',
          false,
        );
        const v = validateResponse(response, {
          ledger,
          cursor,
          witness,
          pins: new Set(pins),
          supportedState: false,
        });
        if (!v.ok) {
          throw new Error(
            JSON.stringify({
              seed,
              cursor,
              witness,
              pins,
              failures: v.failures,
            }),
          );
        }
        return true;
      }),
      { numRuns: 150 },
    );
  });
});
