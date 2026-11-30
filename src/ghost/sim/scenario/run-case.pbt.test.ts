import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { serializeLedger } from '../historian/ledger';
import { runCase } from './run-case';

/** Two full-case runs per property run, 25 property runs: well above Vitest's 5 s default. */
const TEST_TIMEOUT_MS = 300_000;

describe('P2 determinism', () => {
  it(
    'gives identical serialized ledgers and entry IDs for the same seed',
    async () => {
      await fc.assert(
        fc.asyncProperty(fc.integer({ min: 0, max: 0xffffffff }), async (seed) => {
          const a = runCase('case-1', seed);
          const b = runCase('case-1', seed);
          expect(a.ledger.entries.map((e) => e.id)).toEqual(
            b.ledger.entries.map((e) => e.id),
          );
          // Compare without toEqual's diff output: the strings are megabytes long.
          expect(serializeLedger(a.ledger) === serializeLedger(b.ledger)).toBe(
            true,
          );
          // Yield between runs so Vitest worker RPC heartbeats stay responsive.
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }),
        { numRuns: 25 },
      );
    },
    TEST_TIMEOUT_MS,
  );
});
