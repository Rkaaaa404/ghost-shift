import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { serializeLedger } from '../historian/ledger';
import { runCase } from './run-case';

/** Two full-case runs per property run, 25 property runs: well above Vitest's 5 s default. */
const TEST_TIMEOUT_MS = 300_000;

describe('P2 determinism', () => {
  it(
    'gives identical serialized ledgers and entry IDs for the same seed',
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
          const a = runCase('case-1', seed);
          const b = runCase('case-1', seed);
          expect(a.ledger.entries.map((e) => e.id)).toEqual(
            b.ledger.entries.map((e) => e.id),
          );
          // Compare without toEqual's diff output: the strings are megabytes long.
          expect(serializeLedger(a.ledger) === serializeLedger(b.ledger)).toBe(
            true,
          );
        }),
        { numRuns: 25 },
      );
    },
    TEST_TIMEOUT_MS,
  );
});
